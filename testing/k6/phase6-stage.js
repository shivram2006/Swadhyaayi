import http from 'k6/http';
import { check } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:5058';
const TARGET_PATH = __ENV.TARGET_PATH || '/api/v1/health';
const RATE = Number(__ENV.RATE || 500);
const DURATION = __ENV.DURATION || '30s';
const AUTH_TOKEN = __ENV.AUTH_TOKEN || '';

export const options = {
  scenarios: {
    load: {
      executor: 'constant-arrival-rate',
      rate: RATE,
      timeUnit: '1s',
      duration: DURATION,
      preAllocatedVUs: Math.min(600, Math.max(30, Math.ceil(RATE * 0.2))),
      maxVUs: Math.min(1800, Math.max(120, Math.ceil(RATE * 0.75))),
    },
  },
  summaryTrendStats: ['avg', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

export default function () {
  const params = { timeout: '5s' };
  if (AUTH_TOKEN) {
    params.headers = { Authorization: `Bearer ${AUTH_TOKEN}` };
  }
  const res = http.get(`${BASE_URL}${TARGET_PATH}`, params);
  check(res, { 'status 200': (r) => r.status === 200 });
}

export function handleSummary(data) {
  const m = data.metrics;
  const dur = m.http_req_duration?.values || {};
  const reqs = m.http_reqs?.values || {};
  const fail = m.http_req_failed?.values || {};
  const dropped = m.dropped_iterations?.values?.count || 0;
  return {
    stdout: `P6_JSON=${JSON.stringify({
      path: TARGET_PATH,
      targetRps: RATE,
      duration: DURATION,
      achievedRps: Number((reqs.rate || 0).toFixed(1)),
      totalReqs: reqs.count || 0,
      failedCount: fail.passes || 0,
      errorRatePct: Number(((fail.rate || 0) * 100).toFixed(2)),
      dropped,
      p95Ms: Number((dur['p(95)'] || 0).toFixed(2)),
      p99Ms: Number((dur['p(99)'] || 0).toFixed(2)),
      maxMs: Number((dur.max || 0).toFixed(2)),
    })}\n`,
  };
}
