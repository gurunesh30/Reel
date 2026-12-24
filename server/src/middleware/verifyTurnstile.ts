/**
 * Cloudflare Turnstile Verification Middleware
 * Validates Turnstile tokens server-side before allowing high-value auth or seat-hold requests.
 */

import type { Request, Response, NextFunction } from 'express';
import { logger } from '../config/logger.js';

const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const TURNSTILE_TEST_SECRET_KEY = '1x0000000000000000000000000000000AA';
const VERIFY_TIMEOUT_MS = 5000;

interface TurnstileVerifyResponse {
  success: boolean;
  'error-codes'?: string[];
}

function resolveTurnstileSecretKey(): { secret: string; usingFallback: boolean } | null {
  const envSecret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (envSecret) {
    return { secret: envSecret, usingFallback: false };
  }

  if (process.env.NODE_ENV !== 'production') {
    return { secret: TURNSTILE_TEST_SECRET_KEY, usingFallback: true };
  }

  return null;
}

export async function verifyTurnstile(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const bodyToken =
    typeof req.body?.turnstileToken === 'string' ? req.body.turnstileToken.trim() : '';
  const headerToken = req.header('x-turnstile-token')?.trim() ?? '';
  const token = bodyToken || headerToken;

  if (!token) {
    res.status(400).json({
      error: 'Bad Request',
      message: 'Turnstile verification token is required',
    });
    return;
  }

  const secretConfig = resolveTurnstileSecretKey();
  if (!secretConfig) {
    (req.log ?? logger).error('TURNSTILE_SECRET_KEY is not configured in production');
    res.status(503).json({
      error: 'Service Unavailable',
      message: 'Verification service is misconfigured',
    });
    return;
  }

  if (secretConfig.usingFallback) {
    (req.log ?? logger).debug(
      'TURNSTILE_SECRET_KEY not set in non-production; using Cloudflare always-pass test secret'
    );
  }

  const payload = new URLSearchParams({
    secret: secretConfig.secret,
    response: token,
  });
  if (req.ip) {
    payload.set('remoteip', req.ip);
  }

  try {
    const response = await fetch(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: payload.toString(),
      signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
    });

    if (!response.ok) {
      (req.log ?? logger).warn(
        { statusCode: response.status },
        'Cloudflare Turnstile verification endpoint returned non-OK status'
      );
      res.status(503).json({
        error: 'Service Unavailable',
        message: 'Verification service unavailable',
      });
      return;
    }

    const data = (await response.json()) as TurnstileVerifyResponse;
    if (data.success !== true) {
      (req.log ?? logger).warn(
        { errorCodes: data['error-codes'] ?? [] },
        'Cloudflare Turnstile verification rejected'
      );
      res.status(403).json({
        error: 'Forbidden',
        message: 'Turnstile verification failed',
      });
      return;
    }

    next();
  } catch (err) {
    (req.log ?? logger).warn({ err }, 'Cloudflare Turnstile verification request failed');
    res.status(503).json({
      error: 'Service Unavailable',
      message: 'Verification service unavailable',
    });
  }
}
