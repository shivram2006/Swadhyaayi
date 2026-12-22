import http from 'k6/http';
import { Counter } from 'k6/metrics';

const c2xx = new Counter('status_2xx');
const c429 = new Counter('status_429');
const cOther = new Counter('status_other_err');

const TARGET = __ENV.TARGET_URL || 'http://127.0.0.1:5055/api/v1/health';
const MODE = __ENV.MODE || 'ramp';

export const options =
  MODE === 'ratelimit'
    ? {
        scenarios: {
          burst: {
            executor: 'constant-arrival-rate',
            rate: 120,
            timeUnit: '1s',
            duration: '5s',
            preAllocatedVUs: 20,
            maxVUs: 60,
          },
        },
      }
    : {
        scenarios: {
          ramp: {
            executor: 'ramping-arrival-rate',
            startRate: 10,
            timeUnit: '1s',
            preAllocatedVUs: 50,
            maxVUs: 300,
            stages: [
              { duration: '5s', target: 10 },
              { duration: '5s', target: 50 },
              { duration: '5s', target: 100 },
              { duration: '5s', target: 250 },
              { duration: '8s', target: 500 },
              { duration: '5s', target: 500 },
            ],
          },
        },
      };

export default function () {
  const res = http.get(TARGET, { timeout: '5s' });
  if (res.status >= 200 && res.status < 300) c2xx.add(1);
  else if (res.status === 429) c429.add(1);
  else cOther.add(1);
}
