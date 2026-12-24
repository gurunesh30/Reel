/**
 * Lightweight in-memory observability metrics collector.
 * Exposes counters/gauges in JSON and Prometheus text exposition format.
 */

export interface MetricsSnapshot {
  sseActiveConnections: number;
  seatHoldAttempts: number;
  seatHoldConflicts: number;
  seatHoldConflictRate: number;
  rateLimitRejections: number;
  webhookRequests: number;
  webhookLatencyTotalMs: number;
  webhookAvgLatencyMs: number;
  uptimeSeconds: number;
}

class MetricsService {
  private sseActiveConnections = 0;
  private seatHoldAttempts = 0;
  private seatHoldConflicts = 0;
  private rateLimitRejections = 0;
  private webhookRequests = 0;
  private webhookLatencyTotalMs = 0;

  setSseConnections(count: number): void {
    this.sseActiveConnections = count;
  }

  recordSeatHoldAttempt(conflict: boolean): void {
    this.seatHoldAttempts += 1;
    if (conflict) {
      this.seatHoldConflicts += 1;
    }
  }

  recordRateLimitRejection(): void {
    this.rateLimitRejections += 1;
  }

  recordWebhookLatency(durationMs: number): void {
    this.webhookRequests += 1;
    this.webhookLatencyTotalMs += durationMs;
  }

  getSnapshot(dbPoolStats?: { totalCount: number; idleCount: number; waitingCount: number }): MetricsSnapshot & {
    dbPool?: { totalCount: number; idleCount: number; waitingCount: number };
  } {
    const conflictRate =
      this.seatHoldAttempts > 0 ? Number((this.seatHoldConflicts / this.seatHoldAttempts).toFixed(4)) : 0;
    const avgLatency =
      this.webhookRequests > 0 ? Number((this.webhookLatencyTotalMs / this.webhookRequests).toFixed(2)) : 0;

    return {
      sseActiveConnections: this.sseActiveConnections,
      seatHoldAttempts: this.seatHoldAttempts,
      seatHoldConflicts: this.seatHoldConflicts,
      seatHoldConflictRate: conflictRate,
      rateLimitRejections: this.rateLimitRejections,
      webhookRequests: this.webhookRequests,
      webhookLatencyTotalMs: this.webhookLatencyTotalMs,
      webhookAvgLatencyMs: avgLatency,
      uptimeSeconds: Math.floor(process.uptime()),
      ...(dbPoolStats ? { dbPool: dbPoolStats } : {}),
    };
  }

  toPrometheusText(dbPoolStats?: { totalCount: number; idleCount: number; waitingCount: number }): string {
    const snap = this.getSnapshot(dbPoolStats);
    const lines = [
      '# HELP reel_sse_active_connections Current number of active SSE client connections',
      '# TYPE reel_sse_active_connections gauge',
      `reel_sse_active_connections ${snap.sseActiveConnections}`,
      '# HELP reel_seat_hold_attempts_total Total seat hold lock attempts',
      '# TYPE reel_seat_hold_attempts_total counter',
      `reel_seat_hold_attempts_total ${snap.seatHoldAttempts}`,
      '# HELP reel_seat_hold_conflicts_total Total seat hold 409 lock conflicts',
      '# TYPE reel_seat_hold_conflicts_total counter',
      `reel_seat_hold_conflicts_total ${snap.seatHoldConflicts}`,
      '# HELP reel_rate_limit_rejections_total Total requests rejected by rate limiter (429)',
      '# TYPE reel_rate_limit_rejections_total counter',
      `reel_rate_limit_rejections_total ${snap.rateLimitRejections}`,
      '# HELP reel_webhook_requests_total Total payment webhook requests processed',
      '# TYPE reel_webhook_requests_total counter',
      `reel_webhook_requests_total ${snap.webhookRequests}`,
      '# HELP reel_webhook_latency_avg_ms Average payment webhook latency in ms',
      '# TYPE reel_webhook_latency_avg_ms gauge',
      `reel_webhook_latency_avg_ms ${snap.webhookAvgLatencyMs}`,
    ];

    if (snap.dbPool) {
      lines.push(
        '# HELP reel_pg_pool_total Total clients in PostgreSQL pool',
        '# TYPE reel_pg_pool_total gauge',
        `reel_pg_pool_total ${snap.dbPool.totalCount}`,
        '# HELP reel_pg_pool_idle Idle clients in PostgreSQL pool',
        '# TYPE reel_pg_pool_idle gauge',
        `reel_pg_pool_idle ${snap.dbPool.idleCount}`,
        '# HELP reel_pg_pool_waiting Waiting queries in PostgreSQL pool',
        '# TYPE reel_pg_pool_waiting gauge',
        `reel_pg_pool_waiting ${snap.dbPool.waitingCount}`
      );
    }

    return lines.join('\n') + '\n';
  }
}

export const metricsService = new MetricsService();
