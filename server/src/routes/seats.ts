/**
 * Distributed Seat Locking Routes (Redis `SETNX EX 300`)
 * Guarantees mutual exclusion across horizontally scaled API instances.
 */

import { Router } from 'express';
import { z } from 'zod';
import {
  redis,
  buildSeatHoldKey,
  publishSeatEvent,
  HOLD_TTL_SECONDS,
} from '../config/redis.js';
import { validate } from '../middleware/validate.js';
import { optionalAuth } from '../middleware/auth.js';
import { seatHoldLimiter } from '../middleware/rateLimiter.js';
import { metricsService } from '../services/metricsService.js';

const router = Router();

const seatLockSchema = z.object({
  showId: z.string().min(1).max(128),
  seatId: z.string().min(1).max(128),
  userId: z.string().min(1).max(128).optional(),
});

router.post(
  '/hold',
  optionalAuth,
  seatHoldLimiter,
  validate({ body: seatLockSchema }),
  async (req, res) => {
    const { showId, seatId } = req.body as z.infer<typeof seatLockSchema>;
    const userId = req.user?.sub || req.body.userId;

    if (!userId) {
      res.status(400).json({ error: 'Bad Request', message: 'userId or valid Bearer token is required' });
      return;
    }

    const holdKey = buildSeatHoldKey(showId, seatId);

    try {
      // Atomic SETNX with 5-minute TTL
      const result = await redis.set(holdKey, userId, 'EX', HOLD_TTL_SECONDS, 'NX');

      if (result !== 'OK') {
        const currentOwner = await redis.get(holdKey);
        metricsService.recordSeatHoldAttempt(true);

        if (currentOwner === userId) {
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
    const userId = req.user?.sub || req.body.userId;

    if (!userId) {
      res.status(400).json({ error: 'Bad Request', message: 'userId or valid Bearer token is required' });
      return;
    }

    const holdKey = buildSeatHoldKey(showId, seatId);

    try {
      const owner = await redis.get(holdKey);
      if (owner && owner !== userId) {
        res.status(403).json({ error: 'Forbidden', message: 'Cannot release a seat held by another user' });
        return;
      }

      if (owner === userId) {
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

export default router;
