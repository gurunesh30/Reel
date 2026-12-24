/**
 * Reactive Real-Time Event Stream Service (Redis Pub/Sub + SSE)
 * Uses RxJS to broadcast unidirectional live seat locking, expiry, and release events.
 * Supports live EventSource connections with exponential backoff reconnection and
 * Last-Event-ID tracking when VITE_API_URL is configured; otherwise runs local simulation.
 */

import { Subject, Observable } from 'rxjs';
import { filter } from 'rxjs/operators';

export type SSEEventType =
  | 'SEAT_HELD'
  | 'SEAT_RELEASED'
  | 'SEAT_AVAILABLE'
  | 'SEAT_BOOKED'
  | 'HEARTBEAT';

export interface SSEEvent {
  id?: string;
  type: SSEEventType;
  showId: string;
  seatId: string;
  userId?: string;
  timestamp: number;
  expiresAt?: number;
}

export interface ConnectionHandlers {
  onStatusChange?: (status: 'connected' | 'reconnecting' | 'disconnected') => void;
  onReconnect?: (lastEventId: string | null) => void;
}

const API_BASE_URL = (import.meta as ImportMeta & { env?: { VITE_API_URL?: string } }).env?.VITE_API_URL;
const MAX_BACKOFF_MS = 16000;
const BASE_BACKOFF_MS = 1000;

class StreamService {
  private readonly eventBus$ = new Subject<SSEEvent>();
  private activeSimulations: Map<string, number> = new Map();
  private lastEventIds: Map<string, string> = new Map();

  public broadcastEvent(event: SSEEvent): void {
    if (event.id) {
      this.lastEventIds.set(event.showId, event.id);
    }
    this.eventBus$.next(event);
  }

  public getLastEventId(showId: string): string | null {
    return this.lastEventIds.get(showId) ?? null;
  }

  public getShowStream(showId: string): Observable<SSEEvent> {
    return this.eventBus$.asObservable().pipe(
      filter((event) => event.showId === showId)
    );
  }

  /**
   * Opens a real SSE EventSource connection with exponential backoff reconnection
   * and Last-Event-ID tracking. Falls back to simulation when VITE_API_URL is unset.
   */
  public connectShowStream(
    showId: string,
    currentUserId: string,
    handlers: ConnectionHandlers = {}
  ): () => void {
    if (!API_BASE_URL || typeof EventSource === 'undefined') {
      handlers.onStatusChange?.('connected');
      return this.startLiveSimulation(showId, currentUserId);
    }

    let source: EventSource | null = null;
    let reconnectTimer: number | null = null;
    let attempt = 0;
    let isDisposed = false;
    let hasConnectedOnce = false;

    const connect = () => {
      if (isDisposed) return;

      const lastId = this.getLastEventId(showId);
      const url = new URL(`/api/shows/${encodeURIComponent(showId)}/stream`, API_BASE_URL);
      if (lastId) {
        url.searchParams.set('lastEventId', lastId);
      }

      source = new EventSource(url.toString(), { withCredentials: true });

      source.onopen = () => {
        const isReconnect = hasConnectedOnce;
        hasConnectedOnce = true;
        attempt = 0;
        handlers.onStatusChange?.('connected');
        if (isReconnect) {
          handlers.onReconnect?.(this.getLastEventId(showId));
        }
      };

      const handleMessage = (msg: MessageEvent) => {
        try {
          const parsed = JSON.parse(msg.data) as SSEEvent;
          if (msg.lastEventId) {
            parsed.id = msg.lastEventId;
          }
          this.broadcastEvent(parsed);
        } catch {
          // Ignore malformed keepalive frames
        }
      };

      source.onmessage = handleMessage;
      source.addEventListener('seat_update', handleMessage as EventListener);

      source.onerror = () => {
        source?.close();
        source = null;
        if (isDisposed) return;

        handlers.onStatusChange?.('reconnecting');
        const delay = Math.min(BASE_BACKOFF_MS * Math.pow(2, attempt), MAX_BACKOFF_MS);
        attempt += 1;
        reconnectTimer = window.setTimeout(connect, delay);
      };
    };

    connect();

    return () => {
      isDisposed = true;
      if (reconnectTimer !== null) {
        clearTimeout(reconnectTimer);
      }
      source?.close();
      handlers.onStatusChange?.('disconnected');
    };
  }

  /**
   * Simulates remote users concurrently locking/releasing seats via SSE
   */
  public startLiveSimulation(showId: string, currentUserId: string): () => void {
    if (this.activeSimulations.has(showId)) {
      return () => this.stopLiveSimulation(showId);
    }

    const rows = ['A', 'B', 'C', 'D', 'E', 'F'];
    const timerId = window.setInterval(() => {
      const randomRow = rows[Math.floor(Math.random() * rows.length)];
      const randomNum = Math.floor(Math.random() * 10) + 1;
      const seatId = `${showId}_${randomRow}${randomNum}`;

      const isHold = Math.random() > 0.4;
      const remoteUserId = `guest_${Math.floor(Math.random() * 900) + 100}`;

      if (remoteUserId !== currentUserId) {
        this.broadcastEvent({
          id: `sim-${Date.now()}`,
          type: isHold ? 'SEAT_HELD' : 'SEAT_AVAILABLE',
          showId,
          seatId,
          userId: remoteUserId,
          timestamp: Date.now(),
          expiresAt: isHold ? Date.now() + 300 * 1000 : undefined,
        });
      }
    }, 8500);

    this.activeSimulations.set(showId, timerId);
    return () => this.stopLiveSimulation(showId);
  }

  public stopLiveSimulation(showId: string): void {
    const timerId = this.activeSimulations.get(showId);
    if (timerId !== undefined) {
      clearInterval(timerId);
      this.activeSimulations.delete(showId);
    }
  }
}

export const streamService = new StreamService();
