import http from 'k6/http';
import { Counter } from 'k6/metrics';

const c2xx = new Counter('status_2xx');
const c429 = new Counter('status_429');
const cErr = new Counter('status_err');

const RPS = Number(__ENV.TARGET_RPS || 10);
const DURATION = __ENV.DURATION || '8s';
const URL = __ENV.TARGET_URL || 'http://127.0.0.1:5058/api/v1/health';

export const options = {
  scenarios: {
    stage: {
      executor: 'constant-arrival-rate',
      rate: RPS,
      timeUnit: '1s',
      duration: DURATION,
      preAllocatedVUs: Math.min(400, Math.max(20, Math.ceil(RPS / 4))),
      maxVUs: Math.min(1200, Math.max(60, Math.ceil(RPS / 2))),
    },
  },
};

export default function () {
  const res = http.get(URL, { timeout: '5s' });
  if (res.status >= 200 && res.status < 300) c2xx.add(1);
  else if (res.status === 429) c429.add(1);
  else cErr.add(1);
}
