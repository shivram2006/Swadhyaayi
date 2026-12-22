import http from 'k6/http';
import { check } from 'k6';

/**
 * Progressive staged load test (10 -> 5,000 RPS) for Swadhyayi.
 * Uses ramping-arrival-rate so RPS targets are decoupled from VU sleep time.
 *
 * SAFETY:
 * - Default endpoint is stateless /api/health (zero DB load against Atlas).
 * - Override with -e TARGET_PATH=/api/v1/roadmaps only when approved for staging.
 * - abortOnFail stops the run automatically if error rate or P99 latency breaches safety bounds.
 *
 * Example (light smoke — default safe stage):
 *   k6 run testing/k6/staged_load.js -e MAX_STAGE=100
 *
 * Full progressive ramp up to 5,000 RPS (requires explicit approval & staging server):
 *   k6 run testing/k6/staged_load.js -e MAX_STAGE=5000 --summary-export testing/reports/k6/summary.json
 */

const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:5000';
const TARGET_PATH = __ENV.TARGET_PATH || '/api/health';
const MAX_STAGE = Number(__ENV.MAX_STAGE || 100);
const STAGE_DURATION = __ENV.STAGE_DURATION || '15s';

const ALL_STAGES = [10, 50, 100, 250, 500, 1000, 2000, 3000, 4000, 5000];
const SELECTED_STAGES = ALL_STAGES.filter((r) => r <= MAX_STAGE).map((target) => ({
  target,
  duration: STAGE_DURATION,
}));

export const options = {
  scenarios: {
    progressive_rps: {
      executor: 'ramping-arrival-rate',
      startRate: 10,
      timeUnit: '1s',
      preAllocatedVUs: Math.min(200, Math.max(20, Math.ceil(MAX_STAGE / 5))),
      maxVUs: Math.min(2000, Math.max(50, MAX_STAGE)),
      stages: SELECTED_STAGES,
    },
  },
  thresholds: {
    http_req_duration: [
      { threshold: 'p(95)<500', abortOnFail: false },
      { threshold: 'p(99)<1500', abortOnFail: true, delayAbortEval: '10s' },
    ],
    http_req_failed: [
      { threshold: 'rate<0.05', abortOnFail: true, delayAbortEval: '10s' },
    ],
  },
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max', 'count'],
};

export default function () {
  const res = http.get(`${BASE_URL}${TARGET_PATH}`, {
    tags: { endpoint: TARGET_PATH },
    timeout: '5s',
  });

  check(res, {
    'status is 200': (r) => r.status === 200,
    'not rate limited (429)': (r) => r.status !== 429,
  });
}
