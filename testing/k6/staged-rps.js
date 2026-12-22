import http from 'k6/http';
import { Counter } from 'k6/metrics';

const c2xx = new Counter('status_2xx');
const c429 = new Counter('status_429');
const c5xx = new Counter('status_5xx');
const cConnErr = new Counter('conn_errors');

const RPS = Number(__ENV.TARGET_RPS || 100);
const DURATION = __ENV.DURATION || '30s';
const URL = __ENV.TARGET_URL || 'http://127.0.0.1:5058/api/v1/health';
const PRE_VUS = Number(__ENV.PRE_VUS || Math.max(50, Math.ceil(RPS / 2)));
const MAX_VUS = Number(__ENV.MAX_VUS || Math.max(PRE_VUS, RPS));
const AUTH_TOKEN = __ENV.AUTH_TOKEN || '';
const ENFORCE = __ENV.ENFORCE_THRESHOLDS !== 'false';

export const options = {
  noConnectionReuse: false,
  scenarios: {
    stage: {
      executor: 'constant-arrival-rate',
      rate: RPS,
      timeUnit: '1s',
      duration: DURATION,
      preAllocatedVUs: PRE_VUS,
      maxVUs: MAX_VUS,
    },
  },
  thresholds: ENFORCE
    ? {
        http_req_failed: ['rate==0'],
        dropped_iterations: ['count==0'],
        http_req_duration: ['p(95)<500'],
      }
    : undefined,
};

export default function () {
  const params = {
    timeout: '5s',
    headers: AUTH_TOKEN ? { Authorization: `Bearer ${AUTH_TOKEN}` } : {},
  };
  const res = http.get(URL, params);
  if (res.status === 0) cConnErr.add(1);
  else if (res.status >= 200 && res.status < 300) c2xx.add(1);
  else if (res.status === 429) c429.add(1);
  else if (res.status >= 500) c5xx.add(1);
}
