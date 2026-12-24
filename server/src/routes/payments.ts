/**
 * Payment Webhook & Idempotent Checkout Routes
 * - HMAC-SHA256 signature verification on incoming payment webhooks
 * - Idempotency enforced via PostgreSQL UNIQUE constraint on `idempotency_key`
 * - Cleans up Redis hold locks, broadcasts SEAT_BOOKED via Pub/Sub,
 *   signs QR ticket payloads, and emits BOOKING_CONFIRMED on eventBus$.
 */

import { Router } from 'express';
import { z } from 'zod';
import type { Subject } from 'rxjs';
import { prisma } from '../config/prisma.js';
import { redis, buildSeatHoldKey, publishSeatEvent } from '../config/redis.js';
import { validate } from '../middleware/validate.js';
import { verifyWebhookSignature } from '../middleware/webhookSignature.js';
import { signTicketQrPayload, verifyTicketQrPayload } from '../services/qrService.js';
import { metricsService } from '../services/metricsService.js';
import type { AppEvent } from '../services/notificationService.js';

const webhookSchema = z.object({
  idempotencyKey: z.string().min(4).max(128),
  bookingReference: z.string().min(4).max(32),
  showId: z.string().uuid(),
  seatIds: z.array(z.string().uuid()).min(1),
  userId: z.string().min(1).max(128),
  userEmail: z.string().email().max(255),
  userName: z.string().min(1).max(255),
  subtotal: z.number().nonnegative(),
  taxAmount: z.number().nonnegative().default(0),
  convenienceFee: z.number().nonnegative().default(0),
  amount: z.number().nonnegative(),
  paymentMethod: z.enum(['CARD', 'APPLE_PAY', 'GOOGLE_PAY']).default('CARD'),
  providerTransactionId: z.string().min(1).max(255),
});

const verifyQrSchema = z.object({
  token: z.string().min(10),
});

export function createPaymentsRouter(eventBus$: Subject<AppEvent>): Router {
  const router = Router();

  /**
   * Idempotent Payment Webhook endpoint (HMAC-SHA256 verified).
   */
  router.post(
    '/webhook',
    verifyWebhookSignature,
    validate({ body: webhookSchema }),
    async (req, res, next) => {
      const startedAt = Date.now();
      const body = req.body as z.infer<typeof webhookSchema>;

      try {
        // 1. Fast idempotency check before entering transaction
        const existingPayment = await prisma.payment.findUnique({
          where: { idempotency_key: body.idempotencyKey },
          include: { booking: true },
        });

        if (existingPayment) {
          metricsService.recordWebhookLatency(Date.now() - startedAt);
          res.status(200).json({
            idempotentReplay: true,
            booking: existingPayment.booking,
            paymentId: existingPayment.payment_id,
          });
          return;
        }

        const seatPrice = Number((body.subtotal / body.seatIds.length).toFixed(2));

        // 2. ACID transaction creating Booking, BookingSeats, and Payment
        const result = await prisma.$transaction(async (tx) => {
          const qrPayload = signTicketQrPayload({
            bookingId: body.bookingReference,
            bookingReference: body.bookingReference,
            showId: body.showId,
            seats: body.seatIds,
          });

          const booking = await tx.booking.create({
            data: {
              booking_reference: body.bookingReference,
              show_id: body.showId,
              user_id: body.userId,
              user_email: body.userEmail,
              user_name: body.userName,
              subtotal: body.subtotal,
              tax_amount: body.taxAmount,
              convenience_fee: body.convenienceFee,
              total_amount: body.amount,
              status: 'CONFIRMED',
              qr_code_payload: qrPayload,
            },
          });

          await tx.bookingSeat.createMany({
            data: body.seatIds.map((seatId) => ({
              booking_id: booking.booking_id,
              seat_id: seatId,
              show_id: body.showId,
              price_paid: seatPrice,
            })),
          });

          const payment = await tx.payment.create({
            data: {
              booking_id: booking.booking_id,
              idempotency_key: body.idempotencyKey,
              amount: body.amount,
              payment_method: body.paymentMethod,
              status: 'SUCCESS',
              provider_transaction_id: body.providerTransactionId,
            },
          });

          return { booking, payment };
        });

        // 3. Delete temporary Redis holds & broadcast SEAT_BOOKED to all SSE listeners
        for (const seatId of body.seatIds) {
          try {
            await redis.del(buildSeatHoldKey(body.showId, seatId));
          } catch (err) {
            req.log.warn({ err, seatId }, 'Failed to remove Redis hold after booking commit');
          }

          await publishSeatEvent({
            type: 'SEAT_BOOKED',
            showId: body.showId,
            seatId,
            userId: body.userId,
            timestamp: Date.now(),
          });
        }

        // 4. Emit async confirmation notification event
        eventBus$.next({
          type: 'BOOKING_CONFIRMED',
          payload: {
            bookingId: result.booking.booking_id,
            bookingReference: result.booking.booking_reference,
            userEmail: body.userEmail,
            userName: body.userName,
            seats: body.seatIds,
            totalAmount: body.amount,
          },
        });

        metricsService.recordWebhookLatency(Date.now() - startedAt);
        res.status(200).json({
          idempotentReplay: false,
          booking: result.booking,
          paymentId: result.payment.payment_id,
        });
      } catch (err: unknown) {
        metricsService.recordWebhookLatency(Date.now() - startedAt);
        const prismaErr = err as { code?: string };
        if (prismaErr?.code === 'P2002') {
          res.status(409).json({
            error: 'Conflict',
            message: 'One or more seats are already booked or duplicate idempotency key',
          });
          return;
        }
        next(err);
      }
    }
  );

  /**
   * Gate verification endpoint for HMAC-signed QR ticket payloads.
   */
  router.post('/verify-ticket', validate({ body: verifyQrSchema }), (req, res) => {
    const payload = verifyTicketQrPayload(req.body.token);
    if (!payload) {
      res.status(400).json({ valid: false, message: 'Invalid or tampered ticket QR code' });
      return;
    }
    res.status(200).json({ valid: true, ticket: payload });
  });

  return router;
}
