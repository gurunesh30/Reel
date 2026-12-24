/**
 * Shows, Movies & Real-Time SSE Stream Routes
 * Includes RBAC-protected admin endpoints for creating movies and shows.
 */

import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { redis, buildSeatHoldKey } from '../config/redis.js';
import { sseService } from '../services/sseService.js';
import { validate } from '../middleware/validate.js';
import { authenticate, requireRole } from '../middleware/auth.js';

const router = Router();

const showIdParamSchema = z.object({
  showId: z.string().uuid(),
});

const showsQuerySchema = z.object({
  movieId: z.string().uuid().optional(),
  city: z.string().max(100).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const createMovieSchema = z.object({
  title: z.string().min(1).max(255),
  synopsis: z.string().min(1),
  duration_minutes: z.number().int().positive(),
  language: z.string().min(1).max(50).default('English'),
  rating: z.enum(['G', 'PG', 'PG_13', 'R', 'NC_17']).default('PG_13'),
  genres: z.array(z.string()).default([]),
  supported_formats: z
    .array(z.enum(['STANDARD', 'IMAX', 'THREE_D', 'DOLBY_ATMOS', 'FOUR_DX', 'SCREENX']))
    .default(['STANDARD']),
  poster_url: z.string().url().optional(),
  backdrop_url: z.string().url().optional(),
});

const createShowSchema = z.object({
  movie_id: z.string().uuid(),
  screen_id: z.string().uuid(),
  show_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  start_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  end_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  format: z.enum(['STANDARD', 'IMAX', 'THREE_D', 'DOLBY_ATMOS', 'FOUR_DX', 'SCREENX']),
  base_price: z.number().nonnegative(),
});

router.get('/movies', async (_req, res, next) => {
  try {
    const movies = await prisma.movie.findMany({
      where: { is_active: true },
      orderBy: { release_date: 'desc' },
    });
    res.json({ movies });
  } catch (err) {
    next(err);
  }
});

router.get('/theatres', async (req, res, next) => {
  try {
    const city = typeof req.query.city === 'string' ? req.query.city : undefined;
    const theatres = await prisma.theatre.findMany({
      where: city ? { city: { equals: city, mode: 'insensitive' } } : undefined,
      include: { screens: true },
      orderBy: { distance_km: 'asc' },
    });
    res.json({ theatres });
  } catch (err) {
    next(err);
  }
});

router.get('/', validate({ query: showsQuerySchema }), async (req, res, next) => {
  try {
    const { movieId, city, date } = req.query as {
      movieId?: string;
      city?: string;
      date?: string;
    };

    const shows = await prisma.show.findMany({
      where: {
        is_active: true,
        ...(movieId ? { movie_id: movieId } : {}),
        ...(date ? { show_date: new Date(date) } : {}),
        ...(city ? { screen: { theatre: { city: { equals: city, mode: 'insensitive' } } } } : {}),
      },
      include: {
        movie: { select: { movie_id: true, title: true, rating: true, duration_minutes: true } },
        screen: { include: { theatre: true } },
      },
      orderBy: [{ show_date: 'asc' }, { start_time: 'asc' }],
    });

    res.json({ shows });
  } catch (err) {
    next(err);
  }
});

/**
 * Returns full seat map topology merging permanent PostgreSQL bookings
 * with ephemeral Redis `SETNX` holds.
 */
router.get('/:showId/seats', validate({ params: showIdParamSchema }), async (req, res, next) => {
  try {
    const { showId } = req.params;
    const show = await prisma.show.findUnique({
      where: { show_id: showId },
      include: {
        screen: {
          include: {
            seats: { orderBy: [{ row_identifier: 'asc' }, { seat_number: 'asc' }] },
          },
        },
        booking_seats: {
          where: { booking: { status: 'CONFIRMED' } },
          select: { seat_id: true },
        },
      },
    });

    if (!show) {
      res.status(404).json({ error: 'Not Found', message: 'Show not found' });
      return;
    }

    const bookedSeatIds = new Set(show.booking_seats.map((b) => b.seat_id));
    const seatKeys = show.screen.seats.map((s) => buildSeatHoldKey(showId, s.seat_id));

    let holdOwners: (string | null)[] = [];
    if (seatKeys.length > 0) {
      try {
        holdOwners = await redis.mget(...seatKeys);
      } catch (err) {
        req.log.warn({ err }, 'Redis mget failed while building seat map');
      }
    }

    const seats = show.screen.seats.map((seat, idx) => {
      const isBooked = bookedSeatIds.has(seat.seat_id);
      const rawOwner = holdOwners[idx];
      const heldByUserId =
        !isBooked && rawOwner ? rawOwner.replace(/^(user|guest):/, '') : undefined;
      const status = isBooked
        ? 'booked'
        : heldByUserId
        ? 'held'
        : 'available';

      return {
        seatId: seat.seat_id,
        row: seat.row_identifier,
        seatNumber: seat.seat_number,
        tier: seat.seat_tier,
        price: Number(show.base_price) * Number(seat.price_multiplier),
        status,
        heldByUserId,
      };
    });

    res.setHeader('Cache-Control', 'no-store');
    res.json({ showId, seats });
  } catch (err) {
    next(err);
  }
});

/**
 * Unidirectional Server-Sent Events (SSE) stream for live seat updates.
 */
router.get('/:showId/stream', validate({ params: showIdParamSchema }), (req, res) => {
  sseService.addClient(req.params.showId, req, res);
});

/**
 * RBAC Admin Routes
 */
router.post(
  '/movies',
  authenticate,
  requireRole('THEATRE_ADMIN', 'SYSTEM_ADMIN'),
  validate({ body: createMovieSchema }),
  async (req, res, next) => {
    try {
      const movie = await prisma.movie.create({ data: req.body });
      res.status(201).json({ movie });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/',
  authenticate,
  requireRole('THEATRE_ADMIN', 'SYSTEM_ADMIN'),
  validate({ body: createShowSchema }),
  async (req, res, next) => {
    try {
      const data = req.body as z.infer<typeof createShowSchema>;
      const toTime = (t: string) => new Date(`1970-01-01T${t.length === 5 ? `${t}:00` : t}.000Z`);
      const show = await prisma.show.create({
        data: {
          movie_id: data.movie_id,
          screen_id: data.screen_id,
          show_date: new Date(data.show_date),
          start_time: toTime(data.start_time),
          end_time: toTime(data.end_time),
          format: data.format,
          base_price: data.base_price,
        },
      });
      res.status(201).json({ show });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
