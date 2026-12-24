/**
 * Prisma Database Seed Script
 * Idempotently seeds cities/theatres, screens, physical seat layouts,
 * movies, showtimes, and demo users (with bcrypt-hashed passwords).
 */

import bcrypt from 'bcryptjs';
import { PrismaClient, ScreenFormat, SeatTier, AgeRating, UserRole } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('[Seed] Starting database seed...');

  // 1. Seed Users (VIP, Standard, Theatre Admin)
  const users = [
    {
      email: 'vip@reelcinema.com',
      name: 'Alexander Cross',
      password_hash: await bcrypt.hash('reel2026', 12),
      role: UserRole.USER,
      city: 'Metropolis',
    },
    {
      email: 'demo@reelcinema.com',
      name: 'Sarah Connor',
      password_hash: await bcrypt.hash('cinema123', 12),
      role: UserRole.USER,
      city: 'Metropolis',
    },
    {
      email: 'admin@reelcinema.com',
      name: 'Cinema Admin',
      password_hash: await bcrypt.hash('admin2026!', 12),
      role: UserRole.THEATRE_ADMIN,
      city: 'Metropolis',
    },
  ];

  for (const user of users) {
    await prisma.user.upsert({
      where: { email: user.email },
      update: { name: user.name, role: user.role, city: user.city },
      create: user,
    });
  }

  // 2. Seed Theatres
  const theatreDefs = [
    {
      theatre_id: '11111111-1111-1111-1111-111111111111',
      name: 'Grand Palace Cinema',
      city: 'Metropolis',
      location: '450 Downtown Avenue, Metropolis Central',
      distance_km: 1.8,
    },
    {
      theatre_id: '22222222-2222-2222-2222-222222222222',
      name: 'CyberSphere IMAX',
      city: 'Metropolis',
      location: '88 High-Tech Boulevard, Tech District',
      distance_km: 4.2,
    },
    {
      theatre_id: '33333333-3333-3333-3333-333333333333',
      name: 'Arkham Royale Cineplex',
      city: 'Gotham',
      location: '12 Diamond District Way, Gotham',
      distance_km: 2.5,
    },
    {
      theatre_id: '55555555-5555-5555-5555-555555555555',
      name: 'Shibuya Neon Multiplex',
      city: 'Neo Tokyo',
      location: '2-24 Shibuya Crossing, Neo Tokyo',
      distance_km: 0.8,
    },
  ];

  for (const t of theatreDefs) {
    await prisma.theatre.upsert({
      where: { name_city: { name: t.name, city: t.city } },
      update: { location: t.location, distance_km: t.distance_km },
      create: t,
    });
  }

  // 3. Seed Screens & Physical Seat Grids
  const screenDefs = [
    {
      screen_id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      theatre_id: '11111111-1111-1111-1111-111111111111',
      screen_name: 'Screen 1 (Laser IMAX)',
      format: ScreenFormat.IMAX,
      total_seats: 64,
    },
    {
      screen_id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
      theatre_id: '11111111-1111-1111-1111-111111111111',
      screen_name: 'Screen 2 (Dolby Atmos)',
      format: ScreenFormat.DOLBY_ATMOS,
      total_seats: 64,
    },
    {
      screen_id: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
      theatre_id: '22222222-2222-2222-2222-222222222222',
      screen_name: 'Grand Cyber Dome (IMAX 3D)',
      format: ScreenFormat.IMAX,
      total_seats: 64,
    },
  ];

  const rows = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  for (const s of screenDefs) {
    await prisma.screen.upsert({
      where: { theatre_id_screen_name: { theatre_id: s.theatre_id, screen_name: s.screen_name } },
      update: { format: s.format, total_seats: s.total_seats },
      create: s,
    });

    const seatData = rows.flatMap((row) =>
      Array.from({ length: 8 }, (_, idx) => ({
        screen_id: s.screen_id,
        row_identifier: row,
        seat_number: idx + 1,
        seat_tier: row === 'G' || row === 'H' ? SeatTier.VIP : SeatTier.STANDARD,
        price_multiplier: row === 'G' || row === 'H' ? 1.5 : 1.0,
      }))
    );

    await prisma.seat.createMany({ data: seatData, skipDuplicates: true });
  }

  // 4. Seed Movies
  const movieDefs = [
    {
      movie_id: '00000000-0000-0000-0000-000000000001',
      title: 'Cyberpunk: Neon Horizon',
      synopsis:
        'In a sprawling 2088 megalopolis, an augmented detective unearths a rogue synthetic consciousness running the financial underworld.',
      duration_minutes: 148,
      language: 'English',
      rating: AgeRating.R,
      imdb_rating: 8.9,
      genres: ['Sci-Fi', 'Action', 'Cyberpunk'],
      supported_formats: [ScreenFormat.IMAX, ScreenFormat.DOLBY_ATMOS, ScreenFormat.THREE_D],
      backdrop_url: 'https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=1920&q=80',
      poster_url: 'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=800&q=80',
      blurhash: 'L75#*D%M00of~qof%Mof00Rj?bRj',
      release_date: new Date('2026-10-15'),
    },
    {
      movie_id: '00000000-0000-0000-0000-000000000002',
      title: 'Galactic Odyssey: Beyond',
      synopsis:
        'A deep-space exploratory crew ventures through a collapsing wormhole at the edge of Sagittarius A.',
      duration_minutes: 165,
      language: 'English',
      rating: AgeRating.PG_13,
      imdb_rating: 9.1,
      genres: ['Sci-Fi', 'Adventure'],
      supported_formats: [ScreenFormat.IMAX, ScreenFormat.DOLBY_ATMOS],
      backdrop_url: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=1920&q=80',
      poster_url: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=800&q=80',
      blurhash: 'L02$3qIU00%M~qIU00%M00j[?bj[',
      release_date: new Date('2026-10-22'),
    },
  ];

  for (const m of movieDefs) {
    await prisma.movie.upsert({
      where: { title: m.title },
      update: { synopsis: m.synopsis, is_active: true },
      create: m,
    });
  }

  // 5. Seed Shows
  const showDate = new Date('2026-11-06');
  const showDefs = [
    {
      show_id: '10101010-1010-1010-1010-101010101010',
      movie_id: '00000000-0000-0000-0000-000000000001',
      screen_id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      show_date: showDate,
      start_time: new Date('1970-01-01T14:15:00.000Z'),
      end_time: new Date('1970-01-01T16:45:00.000Z'),
      format: ScreenFormat.IMAX,
      base_price: 20.0,
    },
    {
      show_id: '30303030-3030-3030-3030-303030303030',
      movie_id: '00000000-0000-0000-0000-000000000001',
      screen_id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      show_date: showDate,
      start_time: new Date('1970-01-01T18:00:00.000Z'),
      end_time: new Date('1970-01-01T20:30:00.000Z'),
      format: ScreenFormat.IMAX,
      base_price: 22.5,
    },
  ];

  for (const sh of showDefs) {
    await prisma.show.upsert({
      where: {
        screen_id_show_date_start_time: {
          screen_id: sh.screen_id,
          show_date: sh.show_date,
          start_time: sh.start_time,
        },
      },
      update: { base_price: sh.base_price },
      create: sh,
    });
  }

  console.log('[Seed] Database seed completed successfully.');
}

main()
  .catch((err) => {
    console.error('[Seed] Failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
