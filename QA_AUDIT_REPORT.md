# Swadhyayi — Enterprise QA, Security, Networking & Performance Audit Report (Final Docker-Live Pass)

> **Audit Integrity Notice:** This audit was executed in strict **read-only mode** on `fix/audit-hardening` @ `ac91bb0` — zero application source code (`client/src/`, `server/src/`, `avatar-engine/app/`, Docker/CI configs) was modified during this audit. All Docker/DB/ZAP/E2E/k6 tests ran against **isolated local Docker containers** (`swadhyayi-mongo-dev`, `swadhyayi-redis-dev`, `swadhyayi-sandbox:1.0`) — **zero traffic touched MongoDB Atlas**.

Supporting reports:
[TEST_PLAN.md](testing/TEST_PLAN.md) · [TEST_CASES.md](testing/TEST_CASES.md) · [BUG_REGISTER.md](testing/BUG_REGISTER.md) · [SECURITY_REPORT.md](testing/SECURITY_REPORT.md) · [PERFORMANCE_REPORT.md](testing/PERFORMANCE_REPORT.md) · [NETWORK_REPORT.md](testing/NETWORK_REPORT.md) · [TOOL_CONFIGURATION.md](testing/TOOL_CONFIGURATION.md) · [BLOCKED.md](testing/BLOCKED.md) · [README.md](testing/README.md)

---

## 1. Executive Summary
- **Project:** Swadhyayi — Multi-Tenant University Placement Preparation SaaS
- **Audit Date:** 2026-12-22
- **Branch / Commit:** `fix/audit-hardening` @ `ac91bb0`
- **URLs Tested:** `http://localhost:3000` (client prod preview), `http://127.0.0.1:5000` (local Docker MongoDB API), `http://127.0.0.1:5002` (k6 DB-read benchmark)
- **Environment:** Windows 11, 8 logical CPUs, 8 GB RAM, Node `v20.18.1`, Python `3.11.9`, Docker `29.10.2` / Compose `v5.8.1`, MongoDB `7`, Redis `7`
- **Overall Quality Score:** **`82 / 100`** *(adjusted honestly for two newly discovered real runtime defects: `BUG-AUD-19` **Critical** crash on startup when `REDIS_URL` is set, and `BUG-AUD-20` **Medium** intermittent JSON truncation on huge sandbox output)*
- **Final Verdict:** **Not Ready for Production** *(Fix `BUG-AUD-19`, `BUG-AUD-01..06`, `BUG-AUD-16`, and `BUG-AUD-20` + configure live Razorpay keys before production cutover.)*

---

## 2. Application Architecture
- **Frontend:** React `18.3.1` + Vite `6.4.6` + Tailwind CSS `3.4.17` (`33` pages, `42` routes, lazy-loaded via `React.lazy()`, self-hosted `@fontsource` fonts).
- **Backend:** Express `4.21.2` + TypeScript `5.7.3` + Zod `4.6.7` (`12` route modules, `99` endpoints).
- **Database:** MongoDB `7` (`mongoose@9.13.6`, `mongodb@7.9.1`, `11` model files, `20` live collections, `129` live indexes, `maxPoolSize=50`, `minPoolSize=5`).
- **Voice/Avatar Engine:** FastAPI + Python `3.11.9` (`avatar-engine/.venv`, `pytest 9.2.0`).
- **Sandbox:** Hardened disposable Docker container `swadhyayi-sandbox:1.0` (`636 MB`, `--network=none`, non-root `10001:10001`, `--read-only`, `--tmpfs /work:uid=10001,gid=10001,mode=0700`, `--cap-drop=ALL`, `--pids-limit=64`, `--memory=256m`, `--cpus=0.5`).

```mermaid
flowchart LR
  Browser["Browser (React SPA :3000)"] -->|"REST + HttpOnly Cookie + X-CSRF-Token"| API["Express API (:5000)"]
  API --> Mongo[("MongoDB 7 (:27017)")]
  API -->|"BUG-AUD-19: crashes on boot if REDIS_URL set"| Redis[("Redis 7 (:6379)")]
  API -->|"Disposable container"| Sandbox["swadhyayi-sandbox:1.0"]
  API --> Avatar["FastAPI Voice Engine (:8001)"]
```

---

## 3. Testing Coverage Summary
- **Backend / Sandbox / Python:**
  - `sandbox_runner.test.ts` (standalone): **`7/7` PASSED** (`19.0s`)
  - `sandbox_isolation.test.ts`: **`3/3` PASSED**
  - `codingJudge.test.js` (`node --test`): **`8/8` PASSED** (`8.68s`)
  - `avatar-engine` `pytest`: **`3/3` PASSED** (`0.11s`)
  - `testing/sandbox-attacks.js` (live Docker): **`9/10` PASSED** *(1 intermittent fail: `attack-huge-output` → `BUG-AUD-20`)*
- **Frontend (Visible Headed Chromium `PW_HEADLESS=false`):** **`5/5` PASSED** (`54.0s`, `0` console errors, `0` failed requests)
- **Database (Live Docker MongoDB 7):** **`20` collections, `129` indexes, `3` `explain()` queries verified** (all `IXSCAN`)
- **Security:** `npm audit` **`0/0/0/0`** both; ZAP `2.17.1` active **`0 High / 0 Medium / 1 Low`** (expected `csrfToken`); live HTTP probes **`5/5` PASSED**
- **Unverified / Blocked:** Live Razorpay test-mode keys (`RAZORPAY_*`), production TLS/DNS (`NET-04`), fresh Lighthouse retry (hit `ConnectionClosedError` on 8 GB RAM alongside Docker; prior verified `lighthouse-login.json` retained).

---

## 4. Frontend Testing Results (Visible Headed Playwright — `http://localhost:3000`)
| Test | Duration | Result | Details |
|---|---|---|---|
| `TC-01` Auth negative, forgot notice, register | `5.7s` | **PASSED** | Invalid login rejected, forgot notice visible |
| `TC-02` Student 6-viewport sweep (`360..1920`) + coding + mock interview | `19.6s` | **PASSED** | `0px` horizontal overflow, `ConsoleErrors=0`, `FailedReqs=0`, `TTFB=14ms`, `FCP=692ms`, `hasH1=true` |
| `TC-03a` Faculty portal | `9.2s` | **PASSED** | `ConsoleErrors=0`, `FailedReqs=0` |
| `TC-03b` College Admin portal | `8.2s` | **PASSED** | `ConsoleErrors=0`, `FailedReqs=0` |
| `TC-03c` Super Admin portal | `7.7s` | **PASSED** | `ConsoleErrors=0`, `FailedReqs=0` |

![Login Desktop](testing/reports/evidence/frontend/audit-login-1440.png)
![Login Mobile 360px](testing/reports/evidence/responsive/audit-login-360.png)
![Login Accessibility Focus](testing/reports/evidence/accessibility/audit-login-focus.png)
![Faculty Dashboard](testing/reports/evidence/frontend/faculty-dashboard.png)

---

## 5. Backend & Database Results
- **Collections (Local Docker MongoDB 7):** `20` collections (`questioncodings=543`, `questionaptitudes=400`, `roadmaps=19`, `users=6`, `assessments=1`, `institutions=1`, `129` total indexes).
- **`explain('executionStats')` Results:**
  - `institutions` (`{ status: 'ACTIVE' }`): **`FETCH` (IXSCAN)**, `totalDocsExamined=1`, `nReturned=1`, `12ms` (cold)
  - `questioncodings` (`{ difficulty: 'EASY' }`): **`LIMIT` (IXSCAN)**, `totalDocsExamined=20`, `nReturned=20`, `1ms`
  - `users` (`{ email: 'student1@nit.ac.in' }`): **`FETCH` (IXSCAN)**, `totalDocsExamined=1`, `nReturned=1`, `0ms`
- **Redis Startup Defect (`BUG-AUD-19`, Critical):** Starting the compiled server with `REDIS_URL=redis://127.0.0.1:6379` throws synchronously at module load (`Error: REDIS_UNAVAILABLE` at `rateLimiters.js:102` called by `new RedisStore(...) -> loadIncrementScript()` before async `ioredis` connects).

---

## 6. Security Assessment
- **`npm audit`:** Server **`0/0/0/0`** · Client **`0/0/0/0`**
- **OWASP ZAP `2.17.1` Active (`127.0.0.1:5000/api/v1`):** **`0 High · 0 Medium · 1 Low`** (expected JS-readable `csrfToken`) · `2` Info
- **Live Probes:** `UNAUTH_ME=401`, `ALG_NONE=401`, `TRAVERSAL=400`, `MALFORMED_JSON=400`, `UNKNOWN_404=404`
- **Secret Scan:** **`BUG-AUD-01` (Critical)** hardcoded JWT secrets in `docker-compose.yml:53-54`
- **Sandbox Attack Suite (`testing/sandbox-attacks.js`):** **`9/10` PASSED** (`normal-python`, `normal-js`, `normal-cpp`, `infinite-loop`, `fork-bomb`, `memory-bomb`, `network-access`, `env-and-host-fs`, `readonly-rootfs` PASS; `attack-huge-output` hit `BUG-AUD-20`)

---

## 7. Networking Assessment
- Verified loopback-only bindings via `netstat -ano`: `:3000` (`127.0.0.1`), `:5000` (`127.0.0.1`), `:6379` (`127.0.0.1`), `:27017` (`127.0.0.1`).
- Strict CSP (`default-src 'self'`, no Google Fonts) + `nosniff` + `SAMEORIGIN` + `Referrer-Policy` + `Permissions-Policy` live on `:3000`.
- Helmet + `HSTS` + `RateLimit-*` + `Vary: Origin, Accept-Encoding` live on `:5000`.
- `nslookup localhost` → `127.0.0.1`. Production TLS/DNS (`NET-04`): **NOT TESTED** (no prod domain).

---

## 8. Performance Assessment
- **Lighthouse `/login` (verified `testing/reports/lighthouse-login.json`, same build):** Performance **`94`** · Accessibility **`100`** · Best Practices **`100`** · SEO **`91`** · LCP **`2.4 s`** · CLS **`0`** · TBT **`120 ms`**.
- **Initial `/login` JS Bundle:** **`372.17 kB` raw** (`117.99 kB` gzip).

---

## 9. Load Testing Results (`k6 v2.4.0`, Local Docker MongoDB 7, `GET /api/v1/auth/institutions`)

| Target RPS | Achieved RPS | P95 | P99 | Error Rate | Dropped | Status |
|---|---|---|---|---|---|---|
| `10` | `10.2` | `10.65 ms` | `16.49 ms` | `0.00%` | `0` | **PASSED** |
| `50` | `50.0` | `10.22 ms` | `32.69 ms` | `0.00%` | `0` | **PASSED** |
| `100` | `100.0` | `9.31 ms` | `18.61 ms` | `0.00%` | `0` | **PASSED** |
| `250` | `249.8` | `7.40 ms` | `20.80 ms` | `0.00%` | `0` | **PASSED** |
| `500` | `499.9` | `141.51 ms` | `262.41 ms` | `0.00%` | `0` | **PASSED** |
| `1,000` | `500.1` | `1,144.63 ms` | `1,186.03 ms` | `0.00%` | `2,560` | **FAILED (Safety Stop)** |

*(Stateless `/api/v1/health` earlier same build: clean through **`1,000 RPS`** at P95 `184.65 ms`; safety stop at `2,000 RPS` with `53.79%` errors.)*

---

## 10. Scalability Assessment
- Single-node **DB-read ceiling** on Windows/Docker: **`500 RPS`** (`0.00%` error, P95 `141.51 ms`). At `1,000 RPS`, throughput plateaus at `500.1 RPS` with `2,560` dropped iterations and P95 `1,144.63 ms`.
- Single-node **stateless ceiling**: **`1,000 RPS`**.
- To reach `5,000 RPS`: fix **`BUG-AUD-19`** (Redis startup crash), run `>=6–10` replicas behind LB, add Redis response caching for hot read endpoints, and use MongoDB read replicas.

---

## 11. Bug Register (Summary — Full Table in [BUG_REGISTER.md](testing/BUG_REGISTER.md))
- **Critical (`2`):** `BUG-AUD-19` (**NEW** — server crashes on boot when `REDIS_URL` is set!), `BUG-AUD-01` (hardcoded JWT secrets in `docker-compose.yml:53-54`)
- **High (`6`):** `BUG-AUD-02` (unauth Mongo/Redis on `0.0.0.0`), `BUG-AUD-03` (`REDIS_HOST` vs `REDIS_URL`), `BUG-AUD-04` (`client/Dockerfile` missing headers), `BUG-AUD-05` (`nginx.conf` no TLS/CSP), `BUG-AUD-06` (`server/Dockerfile` lacks Docker CLI / keeps `python3`/`gcc`/`g++`), `BUG-AUD-16` (cross-host CSRF cookie mismatch)
- **Medium (`4`):** `BUG-AUD-20` (**NEW** — intermittent JSON truncation on huge sandbox stdout), `BUG-AUD-07` (`JWT_ACCESS_EXPIRES_IN` defaults to `'12h'`), `BUG-AUD-08` (dev API binds `0.0.0.0:5000`), `BUG-AUD-09` (single-node saturation)
- **Low (`8`):** `BUG-AUD-10` (`/login` missing `<h1>`), `BUG-AUD-11` (`127.0.0.1:4173` CORS block), `BUG-AUD-12` (CSP wildcard `*.onrender.com`), `BUG-AUD-13` (Node `20.18.1` `EBADENGINE`), `BUG-AUD-14` (`interview.model.ts` missing tenant `pre` hook), `BUG-AUD-15` (`ci.yml` missing sandbox image), `BUG-AUD-17` (Mongoose 9 `{ new: true }` warning), `BUG-AUD-18` (`sandbox_runner.test.ts` 5s timeout under parallel CPU load)

---

## 12. Security Findings
- **SEC-AUD-01 (Critical):** `BUG-AUD-19` — `REDIS_URL` causes immediate startup crash (`rateLimiters.ts`), forcing fallback or outage.
- **SEC-AUD-02 (Critical):** `BUG-AUD-01` — Hardcoded JWT secrets in `docker-compose.yml:53-54`.
- **SEC-AUD-03 (High):** `BUG-AUD-02`, `BUG-AUD-03`, `BUG-AUD-04`, `BUG-AUD-05`, `BUG-AUD-06`, `BUG-AUD-16`.
- **SEC-AUD-04 (Medium):** `BUG-AUD-07` (`12h` default access TTL), `BUG-AUD-20` (sandbox JSON buffer cap).

---

## 13. Recommendations
1. **Critical (Fix Immediately):** Fix `BUG-AUD-19` (Redis startup crash in `rateLimiters.ts`) and rotate/remove hardcoded JWT secrets in `docker-compose.yml` (`BUG-AUD-01`).
2. **High (Before Production):** Lock down Mongo/Redis bindings & auth (`BUG-AUD-02`), switch Compose/CI to `REDIS_URL` (`BUG-AUD-03`), add security headers to `client/Dockerfile` (`BUG-AUD-04`), add TLS + CSP to `nginx/nginx.conf` (`BUG-AUD-05`), move sandbox execution to Judge0/worker (`BUG-AUD-06`), resolve cross-host CSRF cookie flow (`BUG-AUD-16`), and configure live Razorpay keys.
3. **Medium:** Raise sandbox host JSON stdout cap (`BUG-AUD-20`), default `JWT_ACCESS_EXPIRES_IN` to `'15m'` (`BUG-AUD-07`), bind local API to `127.0.0.1` (`BUG-AUD-08`), plan multi-replica scaling + caching (`BUG-AUD-09`).
4. **Low:** Add `<h1>` on `/login` (`BUG-AUD-10`), tighten `*.onrender.com` CSP (`BUG-AUD-12`), upgrade Node to `20.19+`/`22 LTS` (`BUG-AUD-13`), add tenant `pre` hook on `interview.model.ts` (`BUG-AUD-14`), update CI sandbox job (`BUG-AUD-15`), replace Mongoose `{ new: true }` (`BUG-AUD-17`), bump `sandbox_runner.test.ts` timeouts (`BUG-AUD-18`).

---

## 14. Final Verdict
**Not Ready for Production** — Fixing **`BUG-AUD-19`** (Redis startup crash), **`BUG-AUD-01`** (hardcoded Compose JWT secrets), **`BUG-AUD-02..06`**, **`BUG-AUD-16`**, and **`BUG-AUD-20`** plus configuring live Razorpay keys is required before production cutover.

---

## 15. Test Execution Evidence
- **Screenshots:** `testing/reports/evidence/{frontend,responsive,accessibility,security}/`
- **Headed Activity Log:** `testing/reports/evidence/frontend/headed-activity.log`
- **ZAP Reports:** `testing/reports/zap/zap-active-local.{json,html}`, `zap-passive-prod.{json,html}`
- **Lighthouse Report:** `testing/reports/lighthouse-login.json`
- **k6 Summaries:** `testing/reports/k6-db-full-{10,50,100,250,500,1000}.json`, `k6-stage-*.json`
- **Sandbox Attack Script:** `testing/sandbox-attacks.js`
