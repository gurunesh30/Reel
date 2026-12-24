/**
 * Redis Configuration: Primary Command Client, Pub/Sub Publisher & Subscriber,
 * and Keyspace Expiration Listener (Problem 3A) for automatic SEAT_AVAILABLE broadcasts.
 */

import 'dotenv/config';
import Redis from 'ioredis';
import { logger } from './logger.js';

const DEFAULT_REDIS_URL = 'redis://127.0.0.1:6379';
const REDIS_URL = process.env.REDIS_URL || DEFAULT_REDIS_URL;
const USING_DEFAULT_REDIS_URL = !process.env.REDIS_URL;
const MAX_RETRY_DELAY_MS = 30000;
const ERROR_LOG_THROTTLE_MS = 30000;
export const HOLD_TTL_SECONDS = 300; // 5-minute seat hold TTL

function getSanitizedRedisTarget(urlString: string): string {
  try {
    const parsed = new URL(urlString);
    return `${parsed.protocol}//${parsed.hostname}:${parsed.port || '6379'}`;
  } catch {
    return 'invalid-redis-url';
  }
}

const REDIS_TARGET = getSanitizedRedisTarget(REDIS_URL);

function getErrorReason(err: unknown): string {
  if (!(err instanceof Error)) return String(err);

  const errnoErr = err as NodeJS.ErrnoException & { errors?: unknown[] };
  if (errnoErr.code) return errnoErr.code;
  if (err.message) return err.message;

  if (Array.isArray(errnoErr.errors)) {
    for (const sub of errnoErr.errors) {
      if (sub instanceof Error) {
        const subCode = (sub as NodeJS.ErrnoException).code;
        if (subCode) return subCode;
        if (sub.message) return sub.message;
      }
    }
  }

  return err.name || 'UNKNOWN_ERROR';
}

function createRedisClient(name: string): Redis {
  let retryAttempt = 0;
  let lastLoggedCode: string | null = null;
  let lastLoggedAt = 0;
  let suppressedErrors = 0;

  const client = new Redis(REDIS_URL, {
    lazyConnect: true,
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    retryStrategy(times) {
      retryAttempt = times;
      return Math.min(500 * Math.pow(2, times - 1), MAX_RETRY_DELAY_MS);
    },
  });

  client.on('connect', () => {
    logger.info(
      { client: name, target: REDIS_TARGET, usingDefaultUrl: USING_DEFAULT_REDIS_URL },
      'Redis connected'
    );
  });

  client.on('ready', () => {
    if (suppressedErrors > 0 || retryAttempt > 0) {
      logger.info(
        { client: name, target: REDIS_TARGET, recoveredAfterAttempts: retryAttempt, suppressedErrors },
        'Redis connection recovered'
      );
    }
    retryAttempt = 0;
    lastLoggedCode = null;
    lastLoggedAt = 0;
    suppressedErrors = 0;
  });

  client.on('error', (err) => {
    const code = getErrorReason(err);
    const now = Date.now();
    const shouldLog = code !== lastLoggedCode || now - lastLoggedAt >= ERROR_LOG_THROTTLE_MS;

    if (!shouldLog) {
      suppressedErrors += 1;
      return;
    }

    const nextRetryMs = Math.min(500 * Math.pow(2, Math.max(retryAttempt - 1, 0)), MAX_RETRY_DELAY_MS);
    logger.warn(
      {
        client: name,
        target: REDIS_TARGET,
        usingDefaultUrl: USING_DEFAULT_REDIS_URL,
        code,
        retryAttempt,
        nextRetryMs,
        suppressedErrors,
        err,
      },
      'Redis error'
    );

    lastLoggedCode = code;
    lastLoggedAt = now;
    suppressedErrors = 0;
  });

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

    logger.info({ target: REDIS_TARGET }, 'Redis Pub/Sub and keyspace expiration subscriptions active');
  } catch (err) {
    logger.warn(
      { target: REDIS_TARGET, code: getErrorReason(err), err },
      'Redis unavailable during startup — running in degraded mode'
    );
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
      error: getErrorReason(err),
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
