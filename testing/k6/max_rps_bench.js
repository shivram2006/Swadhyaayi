import http from 'k6/http';
import { check } from 'k6';

/**
 * Max-RPS ceiling benchmark against local stateless /api/health (zero DB load).
 * Measures true single-node Express throughput without rate limiters.
 */
const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:5000';
const TARGET_PATH = __ENV.TARGET_PATH || '/api/health';

export const options = {
  scenarios: {
    ramp_to_5000: {
      executor: 'ramping-arrival-rate',
      startRate: 100,
      timeUnit: '1s',
      preAllocatedVUs: 300,
      maxVUs: 2500,
      stages: [
        { target: 250, duration: '3s' },
        { target: 500, duration: '3s' },
        { target: 1000, duration: '3s' },
        { target: 2000, duration: '3s' },
        { target: 3000, duration: '3s' },
        { target: 4000, duration: '3s' },
        { target: 5000, duration: '3s' },
      ],
    },
  },
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max', 'count'],
};

export default function () {
  const res = http.get(`${BASE_URL}${TARGET_PATH}`, { timeout: '5s' });
  check(res, {
    'status is 200': (r) => r.status === 200,
  });
}
