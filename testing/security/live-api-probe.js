const http = require('http');
const path = require('path');
const fs = require('fs');

process.env.NODE_ENV = 'development';
process.env.MONGO_URI = 'mongodb://127.0.0.1:27017/swadhyayi';
process.env.REDIS_URL = '';

const { createApp } = require(path.resolve(__dirname, '../../server/dist/app.js'));

const req = (port, urlPath, opts = {}) =>
  new Promise((resolve, reject) => {
    const r = http.request({ host: '127.0.0.1', port, path: urlPath, ...opts }, (resp) => {
      let body = '';
      resp.on('data', (c) => (body += c));
      resp.on('end', () => resolve({ status: resp.statusCode, headers: resp.headers, body }));
    });
    r.on('error', reject);
    if (opts.body) r.write(opts.body);
    r.end();
  });

const port = 5058;
const srv = createApp().listen(port, '127.0.0.1', async () => {
  const out = { timestamp: new Date().toISOString(), port };
  try {
    const h = await req(port, '/api/v1/health');
    out.health = { status: h.status, body: JSON.parse(h.body) };
    out.securityHeaders = {
      'content-security-policy': h.headers['content-security-policy'] || null,
      'x-frame-options': h.headers['x-frame-options'] || null,
      'x-content-type-options': h.headers['x-content-type-options'] || null,
      'strict-transport-security': h.headers['strict-transport-security'] || null,
      'x-powered-by': h.headers['x-powered-by'] || null,
      'referrer-policy': h.headers['referrer-policy'] || null,
      'cross-origin-opener-policy': h.headers['cross-origin-opener-policy'] || null,
      'cross-origin-resource-policy': h.headers['cross-origin-resource-policy'] || null,
      connection: h.headers['connection'] || null,
      'keep-alive': h.headers['keep-alive'] || null,
    };

    const corsGood = await req(port, '/api/v1/auth/csrf-token', {
      headers: { Origin: 'http://localhost:3000' },
    });
    const corsEvil = await req(port, '/api/v1/auth/csrf-token', {
      headers: { Origin: 'https://evil.example.com' },
    });
    out.cors = {
      allowedOrigin: {
        origin: 'http://localhost:3000',
        status: corsGood.status,
        acao: corsGood.headers['access-control-allow-origin'] || null,
        credentials: corsGood.headers['access-control-allow-credentials'] || null,
      },
      disallowedOrigin: {
        origin: 'https://evil.example.com',
        status: corsEvil.status,
        acao: corsEvil.headers['access-control-allow-origin'] || null,
      },
    };

    out.csrf = {
      status: corsGood.status,
      setCookieFlags: (corsGood.headers['set-cookie'] || []).map((c) => {
        const parts = c.split(';').map((s) => s.trim());
        return { name: parts[0].split('=')[0], flags: parts.slice(1) };
      }),
    };

    // Unauthenticated access checks on protected endpoints
    out.unauthAccess = {};
    for (const p of [
      '/api/v1/auth/me',
      '/api/v1/coding',
      '/api/v1/students',
      '/api/v1/subscriptions/admin/telemetry',
      '/api/v1/interview/results',
      '/api/v1/assessments',
      '/api/v1/resumes',
      '/api/v1/opportunities',
      '/api/v1/tenants/overview',
    ]) {
      const r = await req(port, p);
      out.unauthAccess[p] = r.status;
    }

    // JWT alg:none attack check
    const badJwt = await req(port, '/api/v1/auth/me', {
      headers: { Authorization: 'Bearer eyJhbGciOiJub25lIn0.eyJ1c2VySWQiOiJhZG1pbiIsInJvbGUiOiJTVVBFUl9BRE1JTiJ9.' },
    });
    out.jwtAlgNone = { status: badJwt.status, body: JSON.parse(badJwt.body) };

    // Rate-limiter disabled proof (35 rapid POSTs to /api/v1/auth/login — previously blocked at 10)
    const burst = {};
    for (let i = 0; i < 35; i++) {
      const r = await req(port, '/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      burst[r.status] = (burst[r.status] || 0) + 1;
    }
    out.rateLimiterDisabledBurst35 = burst;

    // 404 & Path Traversal checks
    const nf = await req(port, '/api/v1/does-not-exist');
    const trav = await req(port, '/api/v1/interview/media/..%2F..%2Fpackage.json');
    const trav2 = await req(port, '/api/v1/interview/media/..%5C..%5Cpackage.json');
    out.notFound404 = { status: nf.status };
    out.pathTraversal = {
      forwardSlash: { status: trav.status, leakedPkg: trav.body.includes('"swadhyayi"') },
      backSlash: { status: trav2.status, leakedPkg: trav2.body.includes('"swadhyayi"') },
    };

    // NoSQL operator injection payload in /api/v1/auth/login (Zod validation should reject 400!)
    const nosql = await req(port, '/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: { $ne: null }, password: { $ne: null } }),
    });
    out.nosqlLoginPayload = { status: nosql.status };

    // Large JSON body check (>10mb limit)
    const bigBody = JSON.stringify({ data: 'A'.repeat(11 * 1024 * 1024) });
    const bigRes = await req(port, '/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(bigBody) },
      body: bigBody,
    });
    out.oversizedPayload11MB = { status: bigRes.status };

    // Root & compression
    const rootRes = await req(port, '/', { headers: { 'Accept-Encoding': 'gzip' } });
    out.rootEndpoint = { status: rootRes.status, encoding: rootRes.headers['content-encoding'] || 'none' };

    const outPath = path.resolve(__dirname, '../reports/live-api-probe.json');
    fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
    console.log(JSON.stringify(out, null, 2));
  } finally {
    srv.close();
    process.exit(0);
  }
});
