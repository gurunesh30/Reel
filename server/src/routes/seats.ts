/**
 * Distributed Seat Locking Routes (Redis `SETNX EX 300`)
 * Guarantees mutual exclusion across horizontally scaled API instances.
 */

import { Router, type Request } from 'express';
import { z } from 'zod';
import {
  redis,
  buildSeatHoldKey,
  publishSeatEvent,
  HOLD_TTL_SECONDS,
} from '../config/redis.js';
import { validate } from '../middleware/validate.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { seatHoldLimiter } from '../middleware/rateLimiter.js';
import { verifyTurnstile } from '../middleware/verifyTurnstile.js';
import { metricsService } from '../services/metricsService.js';

const router = Router();

const OWNER_PREFIX_USER = 'user:';
const OWNER_PREFIX_GUEST = 'guest:';

// Atomically verify hold ownership and transfer from guest:{guestSessionId} to user:{userId} with KEEPTTL.
// Also treats a key already owned by the target user as claimed for idempotent retries.
const CLAIM_HOLD_LUA = `
  local current = redis.call('GET', KEYS[1])
  if not current then
    return {'EXPIRED', -2}
  end
  if current == ARGV[1] then
    redis.call('SET', KEYS[1], ARGV[2], 'KEEPTTL')
    return {'CLAIMED', redis.call('PTTL', KEYS[1])}
  end
  if current == ARGV[2] then
    return {'CLAIMED', redis.call('PTTL', KEYS[1])}
  end
  return {'CONFLICT', -1}
`;

const seatLockSchema = z.object({
  showId: z.string().min(1).max(128),
  seatId: z.string().min(1).max(128),
  guestSessionId: z.string().min(1).max(128).optional(),
  userId: z.string().min(1).max(128).optional(),
  turnstileToken: z.string().optional(),
});

const claimHoldSchema = z.object({
  showId: z.string().min(1).max(128),
  seatIds: z.array(z.string().min(1).max(128)).min(1),
  guestSessionId: z.string().min(1).max(128),
});

function resolveHoldOwner(req: Request): { ownerKey: string; userId: string } | null {
  if (req.user?.sub) {
    return { ownerKey: `${OWNER_PREFIX_USER}${req.user.sub}`, userId: req.user.sub };
  }

  const body = req.body as { guestSessionId?: string; userId?: string };
  if (body.guestSessionId) {
    return { ownerKey: `${OWNER_PREFIX_GUEST}${body.guestSessionId}`, userId: body.guestSessionId };
  }
  if (body.userId) {
    return { ownerKey: `${OWNER_PREFIX_GUEST}${body.userId}`, userId: body.userId };
  }

  return null;
}

router.post(
  '/hold',
  optionalAuth,
  seatHoldLimiter,
  verifyTurnstile,
  validate({ body: seatLockSchema }),
  async (req, res) => {
    const { showId, seatId } = req.body as z.infer<typeof seatLockSchema>;
    const resolved = resolveHoldOwner(req);

    if (!resolved) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'guestSessionId, userId, or valid Bearer token is required',
      });
      return;
    }

    const { ownerKey, userId } = resolved;
    const holdKey = buildSeatHoldKey(showId, seatId);

    try {
      // Atomic SETNX with 5-minute TTL
      const result = await redis.set(holdKey, ownerKey, 'EX', HOLD_TTL_SECONDS, 'NX');

      if (result !== 'OK') {
        const currentOwner = await redis.get(holdKey);
        metricsService.recordSeatHoldAttempt(true);

        if (currentOwner === ownerKey) {
          const ttl = await redis.ttl(holdKey);
          res.status(200).json({
            success: true,
            showId,
            seatId,
            userId,
            expiresAt: Date.now() + Math.max(ttl, 0) * 1000,
          });
          return;
        }

        res.status(409).json({
          error: 'Conflict',
          message: 'Seat is already held by another user',
          showId,
          seatId,
        });
        return;
      }

      metricsService.recordSeatHoldAttempt(false);
      const expiresAt = Date.now() + HOLD_TTL_SECONDS * 1000;

      await publishSeatEvent({
        type: 'SEAT_HELD',
        showId,
        seatId,
        userId,
        timestamp: Date.now(),
        expiresAt,
      });

      res.status(200).json({ success: true, showId, seatId, userId, expiresAt });
    } catch (err) {
      req.log.error({ err, showId, seatId }, 'Failed to acquire seat hold lock');
      res.status(503).json({ error: 'Service Unavailable', message: 'Seat lock service unavailable' });
    }
  }
);

router.post(
  '/release',
  optionalAuth,
  validate({ body: seatLockSchema }),
  async (req, res) => {
    const { showId, seatId } = req.body as z.infer<typeof seatLockSchema>;
    const resolved = resolveHoldOwner(req);

    if (!resolved) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'guestSessionId, userId, or valid Bearer token is required',
      });
      return;
    }

    const { ownerKey, userId } = resolved;
    const holdKey = buildSeatHoldKey(showId, seatId);

    try {
      const owner = await redis.get(holdKey);
      const isMatchingOwner =
        owner === ownerKey || (Boolean(req.user?.sub) && owner === req.user?.sub);

      if (owner && !isMatchingOwner) {
        res.status(403).json({ error: 'Forbidden', message: 'Cannot release a seat held by another user' });
        return;
      }

      if (owner && isMatchingOwner) {
        await redis.del(holdKey);
        await publishSeatEvent({
          type: 'SEAT_AVAILABLE',
          showId,
          seatId,
          userId,
          timestamp: Date.now(),
        });
      }

      res.status(200).json({ success: true, showId, seatId });
    } catch (err) {
      req.log.error({ err, showId, seatId }, 'Failed to release seat hold lock');
      res.status(503).json({ error: 'Service Unavailable', message: 'Seat lock service unavailable' });
    }
  }
);

router.post(
  '/claim-hold',
  authenticate,
  validate({ body: claimHoldSchema }),
  async (req, res) => {
    const { showId, seatIds, guestSessionId } = req.body as z.infer<typeof claimHoldSchema>;
    const userId = req.user!.sub;
    const guestOwner = `${OWNER_PREFIX_GUEST}${guestSessionId}`;
    const userOwner = `${OWNER_PREFIX_USER}${userId}`;
    const uniqueSeatIds = [...new Set(seatIds)];

    const claimed: { seatId: string; expiresAt: number }[] = [];
    const expired: string[] = [];
    const conflicts: string[] = [];

    try {
      for (const seatId of uniqueSeatIds) {
        const holdKey = buildSeatHoldKey(showId, seatId);
        const [status, pttlRaw] = (await redis.eval(
          CLAIM_HOLD_LUA,
          1,
          holdKey,
          guestOwner,
          userOwner
        )) as [string, number];

        if (status === 'CLAIMED') {
          const pttlMs = Math.max(Number(pttlRaw), 0);
          const expiresAt = Date.now() + pttlMs;
          claimed.push({ seatId, expiresAt });

          await publishSeatEvent({
            type: 'SEAT_HELD',
            showId,
            seatId,
            userId,
            timestamp: Date.now(),
            expiresAt,
          });
        } else if (status === 'EXPIRED') {
          expired.push(seatId);
        } else {
          conflicts.push(seatId);
        }
      }

      if (claimed.length === 0) {
        if (expired.length > 0) {
          res.status(410).json({
            error: 'Gone',
            message: 'Seat hold expired before it could be claimed',
            showId,
            claimed,
            expired,
            conflicts,
          });
          return;
        }

        res.status(409).json({
          error: 'Conflict',
          message: 'Selected seats are held by another user',
          showId,
          claimed,
          expired,
          conflicts,
        });
        return;
      }

      const expiresAt = Math.min(...claimed.map((seat) => seat.expiresAt));
      res.status(200).json({
        success: true,
        showId,
        claimed,
        expired,
        conflicts,
        expiresAt,
      });
    } catch (err) {
      req.log.error({ err, showId, seatIds: uniqueSeatIds }, 'Failed to claim guest seat holds');
      res.status(503).json({ error: 'Service Unavailable', message: 'Seat lock service unavailable' });
    }
  }
);

export default router;
