/**
 * Redis Sliding Window Rate Limiter Middleware (Problem 4A)
 * Algorithm: Redis Sorted Set Sliding Window Log (`ZREMRANGEBYSCORE` + `ZADD` + `ZCARD`).
 * Granularity: Configurable per IP, per authenticated user_id, or both.
 * Fails open with a warning if Redis is unreachable so local dev isn't blocked.
 */

import type { Request, Response, NextFunction } from 'express';
import { redis } from '../config/redis.js';
import { metricsService } from '../services/metricsService.js';
import { logger } from '../config/logger.js';

export interface RateLimitOptions {
  keyPrefix: string;
  windowMs: number;
  maxRequests: number;
  keyBy?: 'ip' | 'user' | 'ip_and_user';
}

export function createRateLimiter(options: RateLimitOptions) {
  const { keyPrefix, windowMs, maxRequests, keyBy = 'ip_and_user' } = options;

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const userId = (req as Request & { user?: { sub?: string } }).user?.sub;

    let identifier: string;
    if (keyBy === 'user' && userId) {
      identifier = `user:${userId}`;
    } else if (keyBy === 'ip_and_user' && userId) {
      identifier = `ip:${ip}:user:${userId}`;
    } else {
      identifier = `ip:${ip}`;
    }

    const key = `ratelimit:${keyPrefix}:${identifier}`;
    const now = Date.now();
    const windowStart = now - windowMs;
    const member = `${now}-${Math.random().toString(36).slice(2, 8)}`;

    try {
      const pipeline = redis.pipeline();
      pipeline.zremrangebyscore(key, 0, windowStart);
      pipeline.zadd(key, now, member);
      pipeline.zcard(key);
      pipeline.pexpire(key, windowMs);

      const results = await pipeline.exec();
      const requestCount = Number(results?.[2]?.[1] ?? 0);

      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(Math.max(0, maxRequests - requestCount)));

      if (requestCount > maxRequests) {
        const retryAfterSec = Math.ceil(windowMs / 1000);
        metricsService.recordRateLimitRejection();
        res.setHeader('Retry-After', String(retryAfterSec));
        res.status(429).json({
          error: 'Too Many Requests',
          message: `Rate limit exceeded. Retry in ${retryAfterSec} seconds.`,
          retryAfterSec,
        });
        return;
      }

      next();
    } catch (err) {
      logger.warn({ err, keyPrefix }, 'Rate limiter skipped because Redis is unavailable');
      next();
    }
  };
}

export const authLoginLimiter = createRateLimiter({
  keyPrefix: 'auth_login',
  windowMs: 60 * 1000,
  maxRequests: 10,
  keyBy: 'ip',
});

export const seatHoldLimiter = createRateLimiter({
  keyPrefix: 'seat_hold',
  windowMs: 60 * 1000,
  maxRequests: 25,
  keyBy: 'ip_and_user',
});

export const apiGeneralLimiter = createRateLimiter({
  keyPrefix: 'api_general',
  windowMs: 60 * 1000,
  maxRequests: 120,
  keyBy: 'ip',
});
