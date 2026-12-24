import 'dotenv/config';
import pino from 'pino';
import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';

export const logger = pino({
  level: process.env.LOG_LEVEL || (process.env.NODE_ENV === 'production' ? 'info' : 'debug'),
  serializers: {
    err: pino.stdSerializers.err,
  },
  base: {
    service: 'reel-cinema-server',
    env: process.env.NODE_ENV || 'development',
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      log: pino.Logger;
    }
  }
}

/**
 * Attaches a correlation/request ID and structured child logger to every request.
 */
export function requestLoggerMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incomingId = req.header('x-request-id');
  const requestId = incomingId && incomingId.trim().length > 0 ? incomingId.trim() : crypto.randomUUID();
  const start = Date.now();

  req.requestId = requestId;
  req.log = logger.child({ requestId, method: req.method, path: req.path });
  res.setHeader('x-request-id', requestId);

  res.on('finish', () => {
    req.log.info(
      {
        statusCode: res.statusCode,
        durationMs: Date.now() - start,
        ip: req.ip,
      },
      'request completed'
    );
  });

  next();
}
