import http from 'k6/http';
import { check } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:5059';
const STAGE_TARGET = Number(__ENV.STAGE_TARGET || 100);
const DURATION = __ENV.STAGE_DURATION || '6s';

const preAlloc = Math.min(800, Math.max(20, Math.ceil(STAGE_TARGET * 0.15)));
const maxVUs = Math.min(2000, Math.max(100, Math.ceil(STAGE_TARGET * 0.5)));

export const options = {
  scenarios: {
    stage: {
      executor: 'constant-arrival-rate',
      rate: STAGE_TARGET,
      timeUnit: '1s',
      duration: DURATION,
      preAllocatedVUs: preAlloc,
      maxVUs,
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.05'],
  },
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

export default function () {
  const res = http.get(`${BASE_URL}/api/v1/health`, { timeout: '5s' });
  check(res, {
    'status 200': (r) => r.status === 200,
  });
}

export function handleSummary(data) {
  const m = data.metrics;
  const dur = m.http_req_duration?.values || {};
  const reqs = m.http_reqs?.values || {};
  const failed = m.http_req_failed?.values || {};
  const dropped = m.dropped_iterations?.values?.count || 0;
  const row = {
    targetRps: STAGE_TARGET,
    achievedRps: Number((reqs.rate || 0).toFixed(1)),
    totalReqs: reqs.count || 0,
    droppedIterations: dropped,
    avgMs: Number((dur.avg || 0).toFixed(2)),
    medMs: Number((dur.med || 0).toFixed(2)),
    p90Ms: Number((dur['p(90)'] || 0).toFixed(2)),
    p95Ms: Number((dur['p(95)'] || 0).toFixed(2)),
    p99Ms: Number((dur['p(99)'] || 0).toFixed(2)),
    maxMs: Number((dur.max || 0).toFixed(2)),
    errorRatePct: Number(((failed.rate || 0) * 100).toFixed(2)),
    vusMax: m.vus_max?.values?.max || 0,
  };
  return {
    stdout: `STAGE_JSON=${JSON.stringify(row)}\n`,
  };
}
