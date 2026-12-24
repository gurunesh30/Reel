/**
 * Signed Ticket QR Payload Service
 * Uses HMAC-SHA256 so theatre gate scanners can verify tickets offline/statelessly
 * and reject counterfeit payloads.
 */

import crypto from 'crypto';

const QR_SECRET = process.env.QR_SIGNING_SECRET || 'dev_qr_signing_secret_change_in_prod';

export interface SignedTicketPayload {
  bookingId: string;
  bookingReference: string;
  showId: string;
  seats: string[];
  issuedAt: number;
}

export function signTicketQrPayload(payload: Omit<SignedTicketPayload, 'issuedAt'>): string {
  const fullPayload: SignedTicketPayload = {
    ...payload,
    issuedAt: Date.now(),
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', QR_SECRET)
    .update(encoded)
    .digest('base64url');

  return `${encoded}.${signature}`;
}

export function verifyTicketQrPayload(token: string): SignedTicketPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', QR_SECRET)
    .update(encoded)
    .digest('base64url');

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null;

  try {
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SignedTicketPayload;
  } catch {
    return null;
  }
}
