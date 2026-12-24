/**
 * REEL Cinema Server Entry Point
 * Wires Express routes, Redis Pub/Sub + Keyspace Expiration -> SSE broadcasts,
 * structured logging, observability endpoints, and graceful shutdown.
 */

import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { Subject } from 'rxjs';
import { pool, checkDatabaseHealth } from './config/db.js';
import { prisma } from './config/prisma.js';
import { logger, requestLoggerMiddleware } from './config/logger.js';
import {
  initRedisSubscriptions,
  checkRedisHealth,
  closeRedisConnections,
} from './config/redis.js';
import { sseService } from './services/sseService.js';
import { metricsService } from './services/metricsService.js';
import { startNotificationWorker, type AppEvent } from './services/notificationService.js';
import { apiGeneralLimiter } from './middleware/rateLimiter.js';
import authRouter from './routes/auth.js';
import showsRouter from './routes/shows.js';
import seatsRouter from './routes/seats.js';
import { createPaymentsRouter } from './routes/payments.js';

const app = express();
app.set('trust proxy', 1);

// RxJS Subject for internal asynchronous reactive event processing
export const eventBus$ = new Subject<AppEvent>();
const notificationSub = startNotificationWorker(eventBus$);

// Core middleware
app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization', 'x-turnstile-token', 'x-request-id', 'Last-Event-ID'],
  })
);
app.use(cookieParser());
app.use(
  express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      (req as Request & { rawBody?: Buffer }).rawBody = buf;
    },
  })
);
app.use(requestLoggerMiddleware);

// Health & Readiness endpoints
app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'ok',
    uptimeSeconds: Math.floor(process.uptime()),
  });
});

app.get('/ready', async (_req: Request, res: Response) => {
  const [dbHealth, redisHealth] = await Promise.all([
    checkDatabaseHealth(),
    checkRedisHealth(),
  ]);

  const isReady = dbHealth.status === 'healthy' && redisHealth.status === 'healthy';
  res.status(isReady ? 200 : 503).json({
    status: isReady ? 'ready' : 'degraded',
    checks: {
      postgres: dbHealth,
      redis: redisHealth,
    },
  });
});

// Observability Metrics endpoint (JSON default, Prometheus text via Accept header or ?format=prometheus)
app.get('/metrics', (req: Request, res: Response) => {
  const poolStats = {
    totalCount: pool.totalCount,
    idleCount: pool.idleCount,
    waitingCount: pool.waitingCount,
  };

  if (req.query.format === 'prometheus' || req.accepts(['json', 'text']) === 'text') {
    res.setHeader('Content-Type', 'text/plain; version=0.0.4');
    res.send(metricsService.toPrometheusText(poolStats));
    return;
  }

  res.json(metricsService.getSnapshot(poolStats));
});

// API Routes
app.use('/api', apiGeneralLimiter);
app.use('/api/auth', authRouter);
app.use('/api/shows', showsRouter);
app.use('/api/seats', seatsRouter);
app.use('/api/payments', createPaymentsRouter(eventBus$));

// Global error handler
app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
  req.log?.error({ err }, 'Unhandled server error');
  res.status(500).json({
    error: 'Internal Server Error',
    message: process.env.NODE_ENV === 'production' ? 'Unexpected error occurred' : err.message,
    requestId: req.requestId,
  });
});

const PORT = Number(process.env.PORT) || 5000;
const server = app.listen(PORT, () => {
  logger.info({ port: PORT }, 'REEL Cinema server listening');
  void initRedisSubscriptions((event) => {
    sseService.broadcast(event);
  });
});

// Graceful Shutdown on SIGTERM / SIGINT
let isShuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info({ signal }, 'Graceful shutdown initiated');
  sseService.closeAll();
  notificationSub.unsubscribe();
  eventBus$.complete();

  server.close(async () => {
    await Promise.allSettled([
      closeRedisConnections(),
      prisma.$disconnect(),
      pool.end(),
    ]);
    logger.info('Graceful shutdown complete');
    process.exit(0);
  });

  // Force exit safety timer
  setTimeout(() => {
    logger.warn('Forced exit after shutdown timeout');
    process.exit(1);
  }, 10000).unref();
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
