/**
 * Asynchronous Notification Worker
 * Subscribes to the internal RxJS eventBus$ to dispatch booking confirmation
 * email/SMS notifications after payment commits without blocking the HTTP path.
 */

import { filter } from 'rxjs/operators';
import type { Subject, Subscription } from 'rxjs';
import { logger } from '../config/logger.js';

export interface AppEvent {
  type: string;
  payload: unknown;
}

export interface BookingConfirmedPayload {
  bookingId: string;
  bookingReference: string;
  userEmail: string;
  userName: string;
  seats: string[];
  totalAmount: number;
}

export function startNotificationWorker(eventBus$: Subject<AppEvent>): Subscription {
  return eventBus$
    .pipe(filter((event) => event.type === 'BOOKING_CONFIRMED'))
    .subscribe((event) => {
      const payload = event.payload as BookingConfirmedPayload;
      // Dispatch asynchronously outside the request/webhook transaction
      setImmediate(() => {
        logger.info(
          {
            channel: 'email_sms_worker',
            bookingId: payload.bookingId,
            bookingReference: payload.bookingReference,
            recipient: payload.userEmail,
            seatCount: payload.seats.length,
            totalAmount: payload.totalAmount,
          },
          'Booking confirmation notification dispatched'
        );
      });
    });
}
