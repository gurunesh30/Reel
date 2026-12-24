/**
 * Authentication & RBAC Middleware
 * - Short-lived JWT Access Tokens (15m)
 * - HTTP-only Refresh Tokens (7d) with rotation & revocation list in Redis
 * - Role-Based Access Control (USER, THEATRE_ADMIN, SYSTEM_ADMIN)
 */

import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import { redis } from '../config/redis.js';
import { logger } from '../config/logger.js';

export type UserRoleType = 'USER' | 'THEATRE_ADMIN' | 'SYSTEM_ADMIN';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  name: string;
  role: UserRoleType;
  type: 'access';
}

export interface RefreshTokenPayload {
  sub: string;
  jti: string;
  type: 'refresh';
}

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'dev_access_secret_change_in_prod';
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'dev_refresh_secret_change_in_prod';
export const ACCESS_TOKEN_TTL = '15m';
export const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

declare global {
  namespace Express {
    interface Request {
      user?: AccessTokenPayload;
    }
  }
}

export function signAccessToken(user: {
  user_id: string;
  email: string;
  name: string;
  role: UserRoleType;
}): string {
  const payload: AccessTokenPayload = {
    sub: user.user_id,
    email: user.email,
    name: user.name,
    role: user.role,
    type: 'access',
  };
  return jwt.sign(payload, ACCESS_SECRET, { expiresIn: ACCESS_TOKEN_TTL });
}

export function signRefreshToken(userId: string): { token: string; jti: string } {
  const jti = crypto.randomUUID();
  const payload: RefreshTokenPayload = { sub: userId, jti, type: 'refresh' };
  const token = jwt.sign(payload, REFRESH_SECRET, { expiresIn: REFRESH_TOKEN_TTL_SECONDS });
  return { token, jti };
}

export async function storeRefreshToken(jti: string, userId: string): Promise<void> {
  await redis.set(`refresh:${jti}`, userId, 'EX', REFRESH_TOKEN_TTL_SECONDS);
}

export async function revokeRefreshToken(jti: string): Promise<void> {
  await redis.del(`refresh:${jti}`);
  await redis.set(`revoked:refresh:${jti}`, '1', 'EX', REFRESH_TOKEN_TTL_SECONDS);
}

export async function isRefreshTokenValid(jti: string, userId: string): Promise<boolean> {
  const [revoked, storedOwner] = await Promise.all([
    redis.get(`revoked:refresh:${jti}`),
    redis.get(`refresh:${jti}`),
  ]);
  return !revoked && storedOwner === userId;
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  const decoded = jwt.verify(token, REFRESH_SECRET) as RefreshTokenPayload;
  if (decoded.type !== 'refresh' || !decoded.jti) {
    throw new Error('Invalid refresh token');
  }
  return decoded;
}

/**
 * Verifies the Bearer JWT access token and attaches `req.user`.
 */
export function authenticate(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.header('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized', message: 'Missing bearer access token' });
    return;
  }

  const token = authHeader.slice(7);
  try {
    const decoded = jwt.verify(token, ACCESS_SECRET) as AccessTokenPayload;
    if (decoded.type !== 'access') {
      res.status(401).json({ error: 'Unauthorized', message: 'Invalid token type' });
      return;
    }
    req.user = decoded;
    next();
  } catch (err) {
    logger.debug({ err }, 'Access token verification failed');
    res.status(401).json({ error: 'Unauthorized', message: 'Invalid or expired access token' });
  }
}

/**
 * Attaches `req.user` if a valid Bearer token is present, otherwise continues anonymously.
 */
export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.header('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    try {
      const decoded = jwt.verify(authHeader.slice(7), ACCESS_SECRET) as AccessTokenPayload;
      if (decoded.type === 'access') {
        req.user = decoded;
      }
    } catch {
      // Ignore invalid token for optional auth routes
    }
  }
  next();
}

/**
 * Enforces Role-Based Access Control (RBAC).
 */
export function requireRole(...allowedRoles: UserRoleType[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized', message: 'Authentication required' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: 'Forbidden',
        message: `Requires one of roles: ${allowedRoles.join(', ')}`,
      });
      return;
    }
    next();
  };
}
