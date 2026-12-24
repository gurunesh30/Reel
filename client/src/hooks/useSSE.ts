/**
 * React Hook: useSSE
 * Subscribes to real-time seat lock, expiry, and booking broadcasts via StreamService
 * with automatic exponential backoff reconnection and seat-map resync callback.
 */

import { useEffect, useState, useRef } from 'react';
import { streamService, SSEEvent } from '../services/streamService';
import { SeatStatus } from '../services/api';

interface UseSSEOptions {
  showId: string;
  currentUserId: string;
  onSeatUpdate: (seatId: string, newStatus: SeatStatus, event: SSEEvent) => void;
  onReconnect?: (lastEventId: string | null) => void;
}

export function useSSE({ showId, currentUserId, onSeatUpdate, onReconnect }: UseSSEOptions) {
  const [isConnected, setIsConnected] = useState<boolean>(true);
  const [isReconnecting, setIsReconnecting] = useState<boolean>(false);
  const [lastEvent, setLastEvent] = useState<SSEEvent | null>(null);
  const [lastEventId, setLastEventId] = useState<string | null>(null);

  const onSeatUpdateRef = useRef(onSeatUpdate);
  const onReconnectRef = useRef(onReconnect);

  useEffect(() => {
    onSeatUpdateRef.current = onSeatUpdate;
  }, [onSeatUpdate]);

  useEffect(() => {
    onReconnectRef.current = onReconnect;
  }, [onReconnect]);

  useEffect(() => {
    if (!showId) return;

    const subscription = streamService.getShowStream(showId).subscribe({
      next: (event) => {
        setLastEvent(event);
        if (event.id) {
          setLastEventId(event.id);
        }

        let targetStatus: SeatStatus;
        if (event.type === 'SEAT_HELD') {
          targetStatus = event.userId === currentUserId ? 'held_by_you' : 'held_by_others';
        } else if (event.type === 'SEAT_RELEASED' || event.type === 'SEAT_AVAILABLE') {
          targetStatus = 'available';
        } else if (event.type === 'SEAT_BOOKED') {
          targetStatus = 'booked';
        } else {
          return;
        }

        onSeatUpdateRef.current(event.seatId, targetStatus, event);
      },
      error: () => {
        setIsConnected(false);
      },
    });

    const disconnect = streamService.connectShowStream(showId, currentUserId, {
      onStatusChange: (status) => {
        setIsConnected(status === 'connected');
        setIsReconnecting(status === 'reconnecting');
      },
      onReconnect: (resumedFromId) => {
        setLastEventId(resumedFromId);
        onReconnectRef.current?.(resumedFromId);
      },
    });

    return () => {
      subscription.unsubscribe();
      disconnect();
      setIsConnected(false);
      setIsReconnecting(false);
    };
  }, [showId, currentUserId]);

  return {
    isConnected,
    isReconnecting,
    lastEvent,
    lastEventId,
  };
}
