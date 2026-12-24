/**
 * Authentication Controller
 * Handles register, login, refresh token rotation, logout revocation, and profile lookup.
 */

import bcrypt from 'bcryptjs';
import type { Request, Response } from 'express';
import { prisma } from '../config/prisma.js';
import {
  signAccessToken,
  signRefreshToken,
  storeRefreshToken,
  revokeRefreshToken,
  isRefreshTokenValid,
  verifyRefreshToken,
  REFRESH_TOKEN_TTL_SECONDS,
} from '../middleware/auth.js';

const BCRYPT_SALT_ROUNDS = 12;
const REFRESH_COOKIE_NAME = 'reel_refresh_token';

function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: REFRESH_TOKEN_TTL_SECONDS * 1000,
    path: '/api/auth',
  });
}

export async function register(req: Request, res: Response): Promise<void> {
  const { name, email, password, city } = req.body as {
    name: string;
    email: string;
    password: string;
    city?: string;
  };

  const normalizedEmail = email.toLowerCase().trim();
  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    res.status(409).json({ error: 'Conflict', message: 'An account with this email already exists' });
    return;
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
  const user = await prisma.user.create({
    data: {
      name: name.trim(),
      email: normalizedEmail,
      password_hash: passwordHash,
      role: 'USER',
      city: city?.trim() || 'Metropolis',
    },
    select: {
      user_id: true,
      email: true,
      name: true,
      role: true,
      city: true,
    },
  });

  const accessToken = signAccessToken(user);
  const { token: refreshToken, jti } = signRefreshToken(user.user_id);

  try {
    await storeRefreshToken(jti, user.user_id);
  } catch (err) {
    req.log.warn({ err }, 'Could not persist refresh token in Redis');
  }

  setRefreshCookie(res, refreshToken);
  res.status(201).json({ accessToken, user });
}

export async function login(req: Request, res: Response): Promise<void> {
  const { email, password } = req.body as { email: string; password: string };
  const normalizedEmail = email.toLowerCase().trim();

  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (!user) {
    res.status(401).json({ error: 'Unauthorized', message: 'Invalid email or password' });
    return;
  }

  const isMatch = await bcrypt.compare(password, user.password_hash);
  if (!isMatch) {
    res.status(401).json({ error: 'Unauthorized', message: 'Invalid email or password' });
    return;
  }

  const safeUser = {
    user_id: user.user_id,
    email: user.email,
    name: user.name,
    role: user.role,
    city: user.city,
  };

  const accessToken = signAccessToken(safeUser);
  const { token: refreshToken, jti } = signRefreshToken(user.user_id);

  try {
    await storeRefreshToken(jti, user.user_id);
  } catch (err) {
    req.log.warn({ err }, 'Could not persist refresh token in Redis');
  }

  setRefreshCookie(res, refreshToken);
  res.status(200).json({ accessToken, user: safeUser });
}

export async function refresh(req: Request, res: Response): Promise<void> {
  const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  if (!refreshToken) {
    res.status(401).json({ error: 'Unauthorized', message: 'Missing refresh token cookie' });
    return;
  }

  try {
    const payload = verifyRefreshToken(refreshToken);
    const valid = await isRefreshTokenValid(payload.jti, payload.sub);
    if (!valid) {
      res.status(401).json({ error: 'Unauthorized', message: 'Refresh token revoked or invalid' });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { user_id: payload.sub },
      select: { user_id: true, email: true, name: true, role: true, city: true },
    });
    if (!user) {
      res.status(401).json({ error: 'Unauthorized', message: 'User not found' });
      return;
    }

    // Rotate refresh token: revoke old token, issue a new pair
    await revokeRefreshToken(payload.jti);
    const newAccessToken = signAccessToken(user);
    const nextRefresh = signRefreshToken(user.user_id);
    await storeRefreshToken(nextRefresh.jti, user.user_id);

    setRefreshCookie(res, nextRefresh.token);
    res.status(200).json({ accessToken: newAccessToken, user });
  } catch (err) {
    req.log.debug({ err }, 'Refresh token rotation failed');
    res.status(401).json({ error: 'Unauthorized', message: 'Invalid or expired refresh token' });
  }
}

export async function logout(req: Request, res: Response): Promise<void> {
  const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  if (refreshToken) {
    try {
      const payload = verifyRefreshToken(refreshToken);
      await revokeRefreshToken(payload.jti);
    } catch {
      // Clear cookie even if token was already expired/invalid
    }
  }

  res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/auth' });
  res.status(200).json({ message: 'Signed out successfully' });
}

export async function me(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const user = await prisma.user.findUnique({
    where: { user_id: req.user.sub },
    select: { user_id: true, email: true, name: true, role: true, city: true, created_at: true },
  });

  if (!user) {
    res.status(404).json({ error: 'Not Found', message: 'User not found' });
    return;
  }

  res.json({ user });
}
