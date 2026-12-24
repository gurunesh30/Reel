/**
 * Server-Sent Events (SSE) Broadcast Service
 * Manages long-lived unidirectional streams per show with event IDs, heartbeats,
 * and graceful teardown on SIGTERM.
 */

import type { Request, Response } from 'express';
import type { SeatBroadcastEvent } from '../config/redis.js';
import { metricsService } from './metricsService.js';
import { logger } from '../config/logger.js';

interface SSEClient {
  id: string;
  showId: string;
  res: Response;
  heartbeatTimer: NodeJS.Timeout;
}

class SSEService {
  private readonly clientsByShow = new Map<string, Set<SSEClient>>();
  private eventSequence = 0;

  private updateConnectionMetric(): void {
    let total = 0;
    for (const set of this.clientsByShow.values()) {
      total += set.size;
    }
    metricsService.setSseConnections(total);
  }

  public addClient(showId: string, req: Request, res: Response): void {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no'); // Disable Nginx buffering for SSE
    res.flushHeaders?.();

    const lastEventId = req.header('last-event-id');
    const clientId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    // Tell client to reconnect after 3s if dropped; send initial connected frame
    res.write(`retry: 3000\n`);
    res.write(
      `id: ${++this.eventSequence}\ndata: ${JSON.stringify({
        type: 'HEARTBEAT',
        showId,
        seatId: '',
        timestamp: Date.now(),
        resumedFrom: lastEventId || null,
      })}\n\n`
    );

    const heartbeatTimer = setInterval(() => {
      if (res.writableEnded) return;
      res.write(`: heartbeat ${Date.now()}\n\n`);
    }, 25000);

    const client: SSEClient = { id: clientId, showId, res, heartbeatTimer };

    let showClients = this.clientsByShow.get(showId);
    if (!showClients) {
      showClients = new Set();
      this.clientsByShow.set(showId, showClients);
    }
    showClients.add(client);
    this.updateConnectionMetric();

    logger.debug({ showId, clientId, activeForShow: showClients.size }, 'SSE client connected');

    req.on('close', () => {
      clearInterval(heartbeatTimer);
      const set = this.clientsByShow.get(showId);
      if (set) {
        set.delete(client);
        if (set.size === 0) {
          this.clientsByShow.delete(showId);
        }
      }
      this.updateConnectionMetric();
      logger.debug({ showId, clientId }, 'SSE client disconnected');
    });
  }

  public broadcast(event: SeatBroadcastEvent): void {
    const clients = this.clientsByShow.get(event.showId);
    if (!clients || clients.size === 0) return;

    const eventId = ++this.eventSequence;
    const payload = `id: ${eventId}\nevent: seat_update\ndata: ${JSON.stringify(event)}\n\n`;

    for (const client of clients) {
      if (!client.res.writableEnded) {
        client.res.write(payload);
      }
    }
  }

  public getActiveConnectionCount(): number {
    let total = 0;
    for (const set of this.clientsByShow.values()) {
      total += set.size;
    }
    return total;
  }

  /**
   * Gracefully closes every active SSE stream on server shutdown.
   */
  public closeAll(): void {
    for (const [, clients] of this.clientsByShow) {
      for (const client of clients) {
        clearInterval(client.heartbeatTimer);
        if (!client.res.writableEnded) {
          client.res.write(`event: shutdown\ndata: {"reason":"server_restarting"}\n\n`);
          client.res.end();
        }
      }
    }
    this.clientsByShow.clear();
    this.updateConnectionMetric();
    logger.info('All active SSE streams closed');
  }
}

export const sseService = new SSEService();
