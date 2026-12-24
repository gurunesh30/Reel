/**
 * Redis Configuration: Primary Command Client, Pub/Sub Publisher & Subscriber,
 * and Keyspace Expiration Listener (Problem 3A) for automatic SEAT_AVAILABLE broadcasts.
 */

import Redis from 'ioredis';
import dotenv from 'dotenv';
import { logger } from './logger.js';

dotenv.config();

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
export const HOLD_TTL_SECONDS = 300; // 5-minute seat hold TTL

function createRedisClient(name: string): Redis {
  const client = new Redis(REDIS_URL, {
    lazyConnect: true,
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    retryStrategy(times) {
      return Math.min(times * 200, 3000);
    },
  });

  client.on('connect', () => logger.info({ client: name }, 'Redis connected'));
  client.on('error', (err) => logger.warn({ client: name, err: err.message }, 'Redis error'));

  return client;
}

export const redis = createRedisClient('command');
export const redisPub = createRedisClient('publisher');
export const redisSub = createRedisClient('subscriber');

export function buildSeatHoldKey(showId: string, seatId: string): string {
  return `hold:show_${showId}:seat_${seatId}`;
}

export function buildShowChannel(showId: string): string {
  return `show:${showId}:events`;
}

/**
 * Parses `hold:show_{showId}:seat_{seatId}` back into IDs.
 * Supports UUIDs or slug IDs containing underscores via greedy match.
 */
export function parseSeatHoldKey(key: string): { showId: string; seatId: string } | null {
  const match = /^hold:show_([^:]+):seat_(.+)$/.exec(key);
  if (!match) return null;
  return { showId: match[1], seatId: match[2] };
}

export interface SeatBroadcastEvent {
  type: 'SEAT_HELD' | 'SEAT_RELEASED' | 'SEAT_AVAILABLE' | 'SEAT_BOOKED' | 'HEARTBEAT';
  showId: string;
  seatId: string;
  userId?: string;
  timestamp: number;
  expiresAt?: number;
}

export async function publishSeatEvent(event: SeatBroadcastEvent): Promise<void> {
  try {
    await redisPub.publish(buildShowChannel(event.showId), JSON.stringify(event));
  } catch (err) {
    logger.warn({ err, showId: event.showId, seatId: event.seatId }, 'Failed to publish seat event to Redis');
  }
}

/**
 * Enables keyspace expiration events (`Ex`) and subscribes to:
 *  - `show:*:events` for cross-instance seat status broadcasts
 *  - `__keyevent@0__:expired` for automatic SEAT_AVAILABLE notifications on TTL expiry
 */
export async function initRedisSubscriptions(
  onShowEvent: (event: SeatBroadcastEvent) => void
): Promise<void> {
  try {
    await Promise.all([redis.connect(), redisPub.connect(), redisSub.connect()]);

    // Enable expired keyevent notifications on Redis server (best-effort; managed Redis may pre-configure this)
    try {
      await redis.config('SET', 'notify-keyspace-events', 'Ex');
    } catch (err) {
      logger.warn({ err }, 'Could not set notify-keyspace-events (may already be configured)');
    }

    await redisSub.psubscribe('show:*:events');
    await redisSub.subscribe('__keyevent@0__:expired');

    redisSub.on('pmessage', (_pattern, _channel, message) => {
      try {
        const event = JSON.parse(message) as SeatBroadcastEvent;
        onShowEvent(event);
      } catch (err) {
        logger.warn({ err, message }, 'Invalid JSON on Redis show event channel');
      }
    });

    redisSub.on('message', (channel, message) => {
      if (channel !== '__keyevent@0__:expired') return;
      const parsed = parseSeatHoldKey(message);
      if (!parsed) return;

      const event: SeatBroadcastEvent = {
        type: 'SEAT_AVAILABLE',
        showId: parsed.showId,
        seatId: parsed.seatId,
        timestamp: Date.now(),
      };

      logger.info({ showId: parsed.showId, seatId: parsed.seatId }, 'Seat hold expired — broadcasting SEAT_AVAILABLE');
      onShowEvent(event);
    });

    logger.info('Redis Pub/Sub and keyspace expiration subscriptions active');
  } catch (err) {
    logger.warn({ err }, 'Redis unavailable during startup — running in degraded mode');
  }
}

export async function checkRedisHealth(): Promise<{ status: 'healthy' | 'unhealthy'; latencyMs: number; error?: string }> {
  const start = Date.now();
  try {
    await redis.ping();
    return { status: 'healthy', latencyMs: Date.now() - start };
  } catch (err) {
    return {
      status: 'unhealthy',
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function closeRedisConnections(): Promise<void> {
  await Promise.allSettled([
    redis.quit(),
    redisPub.quit(),
    redisSub.quit(),
  ]);
}
