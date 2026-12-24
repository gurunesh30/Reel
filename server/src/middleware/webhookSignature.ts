/**
 * Payment Webhook HMAC-SHA256 Signature Verification Middleware
 * Prevents spoofed payment confirmation calls using constant-time comparison.
 */

import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';

const WEBHOOK_SECRET = process.env.PAYMENT_WEBHOOK_SECRET || 'dev_webhook_secret_change_in_prod';

export function computeWebhookSignature(rawBody: Buffer | string, secret = WEBHOOK_SECRET): string {
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

export function verifyWebhookSignature(req: Request, res: Response, next: NextFunction): void {
  const signatureHeader = req.header('x-webhook-signature');
  if (!signatureHeader) {
    res.status(401).json({ error: 'Unauthorized', message: 'Missing x-webhook-signature header' });
    return;
  }

  const rawBody =
    (req as Request & { rawBody?: Buffer }).rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}));

  const normalizedProvided = signatureHeader.replace(/^sha256=/, '').trim();
  const expected = computeWebhookSignature(rawBody);

  const providedBuf = Buffer.from(normalizedProvided, 'hex');
  const expectedBuf = Buffer.from(expected, 'hex');

  if (
    providedBuf.length === 0 ||
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    req.log?.warn({ path: req.path }, 'Invalid payment webhook signature');
    res.status(401).json({ error: 'Unauthorized', message: 'Invalid webhook signature' });
    return;
  }

  next();
}
