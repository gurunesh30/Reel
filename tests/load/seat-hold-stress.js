/**
 * k6 Concurrency & Double-Booking Stress Test
 * Simulates 120 concurrent virtual users attempting to hold the EXACT same seat
 * simultaneously and verifies that at most ONE lock succeeds (HTTP 200) while all
 * competing requests are rejected with 409 Conflict or 429 Too Many Requests.
 *
 * Run:
 *   k6 run -e BASE_URL=http://localhost:8080 tests/load/seat-hold-stress.js
 */

import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';

const successLocks = new Counter('seat_hold_200_success');
const conflictLocks = new Counter('seat_hold_409_conflict');
const rateLimited = new Counter('seat_hold_429_limited');

export const options = {
  scenarios: {
    thundering_herd: {
      executor: 'per-vu-iterations',
      vus: 120,
      iterations: 1,
      maxDuration: '30s',
    },
  },
  thresholds: {
    // CRITICAL INVARIANT: Never allow more than 1 concurrent holder for the exact same seat
    seat_hold_200_success: ['count==1'],
    http_req_duration: ['p(95)<500'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:5000';
const SHOW_ID = __ENV.SHOW_ID || '30303030-3030-3030-3030-303030303030';
const SEAT_ID = __ENV.SEAT_ID || 'stress-test-seat-A1';

export default function () {
  const payload = JSON.stringify({
    showId: SHOW_ID,
    seatId: SEAT_ID,
    userId: `k6-vu-${__VU}-${Date.now()}`,
  });

  const res = http.post(`${BASE_URL}/api/seats/hold`, payload, {
    headers: { 'Content-Type': 'application/json' },
  });

  if (res.status === 200) successLocks.add(1);
  if (res.status === 409) conflictLocks.add(1);
  if (res.status === 429) rateLimited.add(1);

  check(res, {
    'status is 200, 409, or 429': (r) => r.status === 200 || r.status === 409 || r.status === 429,
  });
}
