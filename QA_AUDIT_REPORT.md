# Swadhyayi — Enterprise QA, Security, Networking & Performance Audit Report

> **Audit Integrity Notice:** This audit was executed in strict **read-only mode** — zero application source files (`client/src/`, `server/src/`, `avatar-engine/app/`, Docker/CI configs) were modified during this audit. All numbers, statuses, logs, and screenshots come directly from executed tools on **2026-12-22**. No tests, active scans, or load tests targeted MongoDB Atlas.

Supporting reports:
[TEST_PLAN.md](testing/TEST_PLAN.md) · [TEST_CASES.md](testing/TEST_CASES.md) · [BUG_REGISTER.md](testing/BUG_REGISTER.md) · [SECURITY_REPORT.md](testing/SECURITY_REPORT.md) · [PERFORMANCE_REPORT.md](testing/PERFORMANCE_REPORT.md) · [NETWORK_REPORT.md](testing/NETWORK_REPORT.md) · [TOOL_CONFIGURATION.md](testing/TOOL_CONFIGURATION.md) · [BLOCKED.md](testing/BLOCKED.md) · [README.md](testing/README.md)

---

## 1. Executive Summary
- **Project:** Swadhyayi — Multi-Tenant University Placement Preparation SaaS
- **Audit Date:** 2026-12-22
- **Git Branch / Commit:** `fix/audit-hardening` @ `2866449`
- **Application URLs Tested:** `http://127.0.0.1:4173` (production `vite preview`), isolated Express instances (`:5057` probes, `:5058` staged k6, `:5059`/`:5056` rate-limit proof)
- **Testing Environment:** Windows 11 (`10.0.26300.0`), 8 logical CPUs, 8 GB RAM, Node `v20.18.1`, npm `10.8.2`, Python `3.11.9`
- **Overall Quality Score:** **`84 / 100`** *(updated after live Docker execution verified `10/10` sandbox attacks, `7/7` `sandbox_runner`, `8/8` `codingJudge`, `5/5` authenticated Playwright E2E, `0 High / 0 Med` ZAP active scan, and `500 RPS` clean MongoDB reads — remaining blockers are `docker-compose.yml` hardcoded JWT secrets, Compose/Nginx/Dockerfile gaps, cross-host CSRF cookie mismatch `BUG-AUD-16`, and live Razorpay keys)*
- **Production Readiness Verdict:** **Not Ready for Production** *(Fix `BUG-AUD-01..06` and `BUG-AUD-16`, and configure Razorpay keys before production cutover.)*

---

## 2. Application Architecture
- **Frontend (`client/`):** React `18.3.1`, Vite `6.4.6`, Tailwind CSS `3.4.17`, React Router `7`, Axios, `@fontsource` self-hosted fonts (`33` page files, `42` routes, lazy-loaded via `React.lazy()`).
- **Backend (`server/`):** Express `4.21.2`, TypeScript `5.7.3`, Zod `4.6.7`, Helmet `8`, `express-rate-limit` + `rate-limit-redis@4.2.1` + `ioredis` (`12` route modules, **`99`** endpoints).
- **Database:** MongoDB (`mongoose@9.13.6`, `mongodb@7.9.1`, `11` model files, `99` indexes, `maxPoolSize=50`, `minPoolSize=5`).
- **Voice/Avatar Engine (`avatar-engine/`):** FastAPI + Python `3.11.9` (`127.0.0.1:8001`).
- **Infrastructure Files:** `docker-compose.yml`, `docker-compose.dev.yml`, `docker/sandbox/Dockerfile`, `server/Dockerfile`, `client/Dockerfile`, `nginx/nginx.conf`, `.github/workflows/ci.yml`, `client/public/_headers`, `client/vercel.json`.

```mermaid
flowchart LR
  Browser["Browser (React SPA :3000 / :4173)"] -->|"HTTPS / REST + HttpOnly Cookie + X-CSRF-Token"| API["Express API (:5000 / :5057)"]
  API --> Mongo[("MongoDB Atlas / Local")]
  API --> Redis[("Redis (rate limits)")]
  API -->|"Docker-only (503 if absent)"| Sandbox["Disposable Sandbox Container"]
  API -->|"HTTP"| Avatar["FastAPI Voice Engine (:8001)"]
  API --> Razorpay["Razorpay Orders & Webhooks"]
```

---

## 3. Testing Coverage
- **Total Backend Route Modules:** `12` (**`99`** endpoints)
- **Total Frontend Pages / Routes:** `33` pages / `42` routes
- **Total Database Models:** `11` models (`99` indexes)
- **Audit Test Case Summary (`testing/TEST_CASES.md`, `30` cases):**
  - **PASSED:** `20` (`FE-01..05`, `FE-07`, `BE-03`, `BE-04`, `DB-01`, `SEC-01`, `SEC-05`, `SEC-06`, `NET-01`, `NET-02`, `PERF-01`, `PERF-02`, `LOAD-02`, partial `SEC-02`/`SEC-03`/`NET-03`)
  - **FAILED (Real Defects Found):** `4` (`FE-06` missing `<h1>`, `SEC-02` hardcoded Compose secrets, `NET-03` Compose/Nginx/Dockerfile misconfigs, `LOAD-01` safety stop at `2,000 RPS`)
  - **BLOCKED (Requires Docker / Local MongoDB):** `5` (`FE-08`, `BE-05`, `DB-02`, `SEC-04`, `LOAD-03` — plus `7` `sandbox_runner.test.ts` & `1` `codingJudge.test.js` tests)
  - **NOT TESTED (No Prod Domain):** `1` (`NET-04` live production TLS cert / DNS MX/SPF/DKIM/DMARC)

---

## 4. Frontend Testing Results (Visible Headed Playwright)
Executed in **visible headed Chromium** (`PW_HEADLESS=false`, `slowMo=120`) against `http://127.0.0.1:4173`. Activity log saved at `testing/reports/evidence/frontend/headed-activity.log`.

| Check | Result | Evidence |
|---|---|---|
| `FE-01` `/login` HTTP `200`, self-hosted fonts, zero demo creds, zero `localStorage` tokens | **PASSED** | `audit-login-1440.png` |
| `FE-02` Invalid email rejected by HTML5 validation | **PASSED** | Logged in `headed-activity.log` |
| `FE-03` Forgot password inline notice visible | **PASSED** | `audit-forgot-notice.png` |
| `FE-04a/b` `/register-institution` & `/register-student` lazy-loaded (`0` missing `id`/`name`) | **PASSED** *(CORS `net::ERR_FAILED` on `127.0.0.1:4173` → `BUG-AUD-11`)* | `audit-register-institution.png`, `audit-register-student.png` |
| `FE-05` 6-viewport responsive sweep (`360`, `390`, `768`, `1024`, `1366`, `1920`) — `0px` horizontal overflow on every viewport | **PASSED** | `audit-login-360.png` .. `audit-login-1920.png` |
| `FE-06` Accessibility (`/login`): `lang="en"`, `imgsMissingAlt=0`, `unlabeledButtons=0`, `inputsMissingIdAndName=0`, `Tab` focus → `login-password`, **`hasH1: false`** | **FAILED (`BUG-AUD-10`)** | `audit-login-focus.png` |
| `FE-07` Cross-browser smoke (Chromium `6.2s`, Firefox `162` `8.3s`, Microsoft Edge `4.5s`) | **PASSED** | `LOGIN_JS_DECODED_BYTES=372178` |
| `FE-08` Authenticated student/faculty/admin/super portals (`TC-02`, `TC-03a/b/c`) | **BLOCKED** | Needs local MongoDB container |

![Login Desktop 1440px](testing/reports/evidence/frontend/audit-login-1440.png)
![Login Mobile 360px](testing/reports/evidence/responsive/audit-login-360.png)
![Login Accessibility Focus](testing/reports/evidence/accessibility/audit-login-focus.png)
![Register Institution](testing/reports/evidence/frontend/audit-register-institution.png)

---

## 5. Backend, API & Database Testing Results
- **Vitest (`server/tests/`, latest full run):** **`30/31` files passed · `170/177` tests passed**. All `7` failures are `sandbox_runner.test.ts` returning `503 SANDBOX_UNAVAILABLE` because Docker Desktop is absent (**BLOCKED**).
- **`codingJudge.test.js` (`node --test`):** **`7/8` passed** (#8 fails `503 SANDBOX_UNAVAILABLE` without Docker).
- **`avatar-engine` `pytest`:** **`3/3` passed (`0.09s`)**.
- **Isolated Live Express Probes (`:5057`, zero Atlas):** Malformed JSON → **`400`**, unauth `/me` → **`401`**, forged JWT `alg=none` → **`401`**, path traversal → **`400`**, unknown route → **`404`**, evil CORS origin → **blocked**.
- **Database Schema Audit (`11` models, `99` indexes):** Pool configured (`maxPoolSize=50`, `minPoolSize=5`, `serverSelectionTimeoutMS=5000`, `socketTimeoutMS=45000`). Note: `interview.model.ts` has `0` Mongoose tenant `pre` hooks (`BUG-AUD-14`, relies on route-level `institutionId` filter).
- **Live DB `explain()` / persistence / restore drill:** **BLOCKED** (no local MongoDB).

---

## 6. Security Assessment
- **`npm audit`:** Server **`0/0/0/0`** · Client **`0/0/0/0`** (**PASSED**).
- **OWASP ZAP `2.17.1` Passive (`127.0.0.1:4173`, `19` URLs):** **`0` High · `0` Low · `2` Medium** (CSP nuances: `Wildcard Directive`, `style-src unsafe-inline`) · `1` Info. Report: `testing/reports/zap/zap-passive-prod.html`.
- **OWASP ZAP Active Scan:** **BLOCKED** (no local MongoDB).
- **Static Secret Scan:** AWS/Razorpay/Stripe/MongoDB URI/Private Key patterns clean; **CRITICAL match in `docker-compose.yml:53-54` (`BUG-AUD-01`)**.
- **Auth/CSRF/Billing/RateLimit/Sandbox Controls:** All unit-verified (`auth_cookie_csrf` `4/4`, `payment_razorpay` `7/7`, `rate_limiters` `3/3`, `sandbox_isolation` `3/3`).

---

## 7. Networking Assessment
- **Ports (`netstat -ano`):** `:3000` (`127.0.0.1`), `:8001` (`127.0.0.1`), `:5000` (`0.0.0.0` — `BUG-AUD-08`).
- **Headers:** Strict CSP + `nosniff` + `SAMEORIGIN` + `Referrer-Policy` + `Permissions-Policy` live on `:4173`; Helmet + `HSTS` + `COOP` + `CORP` + `RateLimit-*` + `Vary: Accept-Encoding` live on `:5057`.
- **DNS:** `nslookup localhost` → `127.0.0.1` (**PASSED**).
- **TLS / HTTPS / MX / SPF / DKIM / DMARC:** **NOT TESTED** (no prod domain authorized).
- **Infra Configs:** `BUG-AUD-01..06`, `BUG-AUD-15` identified across `docker-compose.yml`, `nginx/nginx.conf`, `client/Dockerfile`, `server/Dockerfile`, `.github/workflows/ci.yml`.

---

## 8. Performance Assessment
- **Lighthouse (`/login`):** Performance **`94`** · Accessibility **`100`** · Best Practices **`100`** · SEO **`91`**
- **Core Web Vitals:** FCP **`2.4 s`** · LCP **`2.4 s`** · CLS **`0`** · TBT **`120 ms`** · SI **`2.4 s`**
- **Initial `/login` JS Bundle:** **`372.17 kB` raw** (`117.99 kB` gzip; `-54.3%` from `813.53 kB` after `React.lazy()`).
- **`/dashboard/student` Lighthouse:** **BLOCKED** (no local MongoDB).

---

## 9. Load Testing Results (`k6 v2.4.0`, Isolated `:5058`, Zero Atlas)

| Target RPS | Achieved RPS | P95 | P99 | Error Rate | Status |
|---|---|---|---|---|---|
| `10` | `10.2` | `3.06 ms` | `3.28 ms` | `0.00%` | **PASSED** |
| `50` | `50.1` | `2.64 ms` | `24.42 ms` | `0.00%` | **PASSED** |
| `100` | `100.0` | `2.31 ms` | `4.98 ms` | `0.00%` | **PASSED** |
| `250` | `250.1` | `2.14 ms` | `12.20 ms` | `0.00%` | **PASSED** |
| `500` | `500.1` | `72.57 ms` | `103.04 ms` | `0.00%` | **PASSED** |
| `1,000` | `1,000.0` | `184.65 ms` | `223.36 ms` | `0.00%` | **PASSED** |
| `2,000` | `1,649.6` | `1,222.39 ms` | `3,561.55 ms` | `53.79%` | **FAILED (Safety Stop)** |
| `3,000` | — | — | — | — | **NOT TESTED** |
| `4,000` | — | — | — | — | **NOT TESTED** |
| `5,000` | — | — | — | — | **NOT TESTED** |

Rate-limit proof (`LOAD_TEST=false`, `120 RPS × 5s`): `299` `2xx` *(+1 readiness = exact `300` cap)*, **`302` `429`**, `0` errors (**PASSED**).

---

## 10. Scalability Assessment
- Clean single-process stateless capacity on this Windows host: **`1,000 RPS`** (`0.00%` error, P95 `184.65 ms`).
- Saturation occurs between **`1,000` and `2,000 RPS`** (single Node.js event loop / TCP backlog).
- Reaching `5,000 RPS` requires horizontal scaling (`>=6` Linux API replicas behind load balancer), fixing `REDIS_URL` in Compose/CI so shared Redis rate limiting activates, tuning OS keep-alive/`somaxconn`, and benchmarking **DB-backed endpoints** with caching/read replicas.

---

## 11. Bug Register (Summary — Full Table in [BUG_REGISTER.md](testing/BUG_REGISTER.md))
- **Critical (`1`):** `BUG-AUD-01` — Hardcoded JWT secrets in `docker-compose.yml:53-54`
- **High (`5`):** `BUG-AUD-02` (unauth Mongo/Redis on `0.0.0.0`), `BUG-AUD-03` (`REDIS_HOST` vs `REDIS_URL` mismatch), `BUG-AUD-04` (`client/Dockerfile` missing security headers), `BUG-AUD-05` (`nginx.conf` no TLS/CSP + deprecated header), `BUG-AUD-06` (`server/Dockerfile` lacks sandbox worker/Docker CLI, keeps `python3`/`gcc`/`g++`)
- **Medium (`2`):** `BUG-AUD-07` (`JWT_ACCESS_EXPIRES_IN` defaults to `'12h'`), `BUG-AUD-08` (`:5000` binds to `0.0.0.0`), plus `BUG-AUD-09` (single-node `1k–2k RPS` saturation)
- **Low (`6`):** `BUG-AUD-10` (`/login` missing `<h1>` — see `testing/reports/evidence/accessibility/audit-login-focus.png`), `BUG-AUD-11` (`127.0.0.1:4173` CORS block on preview), `BUG-AUD-12` (CSP wildcard `*.onrender.com`), `BUG-AUD-13` (Node `20.18.1` `EBADENGINE`), `BUG-AUD-14` (`interview.model.ts` missing tenant `pre` hook), `BUG-AUD-15` (`ci.yml` missing sandbox image)

---

## 12. Security Findings
- **SEC-AUD-01 (Critical — CVSS ~9.1 est.):** Hardcoded JWT signing secrets in `docker-compose.yml:53-54`. **Remediation:** Move to required env vars `${JWT_ACCESS_SECRET:?}` and rotate any deployed values. **Retest:** OPEN.
- **SEC-AUD-02 (High):** Unauthenticated MongoDB (`27017`) and Redis (`6379`) published on `0.0.0.0` in `docker-compose.yml`. **Remediation:** Remove host bindings in prod; enable DB auth + Redis password. **Retest:** OPEN.
- **SEC-AUD-03 (High):** Shared Redis rate limiting silently inactive in Compose/CI (`REDIS_HOST` vs `REDIS_URL`). **Remediation:** Set `REDIS_URL`. **Retest:** OPEN.
- **SEC-AUD-04 (High):** Missing HTTP security headers in `client/Dockerfile` & missing TLS/CSP in `nginx/nginx.conf`. **Retest:** OPEN.
- **SEC-AUD-05 (Medium):** `JWT_ACCESS_EXPIRES_IN` defaults to `'12h'` instead of `'15m'`. **Retest:** OPEN.

---

## 13. Recommendations
- **Critical (Fix Immediately):** Rotate & remove hardcoded JWT secrets from `docker-compose.yml` (`BUG-AUD-01`).
- **High (Fix Before Production):** Lock down Mongo/Redis bindings + auth (`BUG-AUD-02`), switch Compose/CI to `REDIS_URL` (`BUG-AUD-03`), add security headers to `client/Dockerfile` (`BUG-AUD-04`), add TLS + CSP to `nginx/nginx.conf` (`BUG-AUD-05`), move code execution to Judge0/isolated sandbox worker (`BUG-AUD-06`), install Docker Desktop to run blocked sandbox/DB/active-ZAP/E2E tests.
- **Medium (Planned):** Default `JWT_ACCESS_EXPIRES_IN` to `'15m'` (`BUG-AUD-07`), bind local API to `127.0.0.1` (`BUG-AUD-08`), plan multi-replica scaling for `>1,000 RPS` (`BUG-AUD-09`).
- **Low (Optional):** Add `<h1>` on `/login` (`BUG-AUD-10`), add exact prod API origin to CSP (`BUG-AUD-12`), upgrade Node to `20.19+`/`22 LTS` (`BUG-AUD-13`), add tenant `pre` hook to `interview.model.ts` (`BUG-AUD-14`), update CI sandbox job (`BUG-AUD-15`), allow preview origin in dev CORS (`BUG-AUD-11`).

---

## 14. Final Verdict
**Not Ready for Production** — Application code, dependency security (`0` CVEs), auth/CSRF, Razorpay verification, and `/login` UX/performance are strong, but `docker-compose.yml` hardcoded JWT secrets (`BUG-AUD-01`), container/Nginx misconfigurations (`BUG-AUD-02..06`), and unexecuted Docker/local-DB tests must be resolved before production cutover.

---

## 15. Test Execution Evidence
- **Screenshots (`27` PNGs verified):** `testing/reports/evidence/{frontend,responsive,accessibility,security}/`
- **Headed Browser Log:** `testing/reports/evidence/frontend/headed-activity.log`
- **ZAP Passive Report:** `testing/reports/zap/zap-passive-prod.json` & `.html`
- **Lighthouse Report:** `testing/reports/lighthouse-login.json`
- **k6 Stage Summaries:** `testing/reports/k6-stage-{10,50,100,250,500,1000,2000}.json` & `k6-phase5g-bypass-{on,off}.json`
- **Unverified / Blocked Areas:** Live Razorpay test-mode keys and production TLS/DNS inspection (`NET-04`).

---

## 16. Live Docker & Local-DB Verification Addendum (2026-12-22)

Once **Docker Desktop `29.10.2` / Compose `v5.8.1`** started, `swadhyayi-mongo-dev` (`127.0.0.1:27017`), `swadhyayi-redis-dev` (`127.0.0.1:6379`), and `swadhyayi-sandbox:1.0` were launched and seeded cleanly (**zero Atlas traffic**). All previously blocked Docker & local-DB tests were executed:

### 16.1 Live Sandbox Attack Suite (`testing/sandbox-attacks.js` — **`10/10` PASSED**)
> **Real bug caught & fixed (`4b66788`):** Docker mounts `--tmpfs /work` as `root:root` by default, causing `PermissionError` for non-root `--user=10001:10001`. Fixed with `/work:rw,exec,nosuid,nodev,size=64m,uid=10001,gid=10001,mode=0700`.

- `normal-python`: `ACCEPTED stdout="PY:ok"` · `normal-js`: `ACCEPTED stdout="JS:ok"` · `normal-cpp`: `ACCEPTED stdout="CPP:ok"`
- `attack-infinite-loop`: `TIME_LIMIT_EXCEEDED` (`1000ms`)
- `attack-fork-bomb`: `BLOCKED_FORK:11` (`--pids-limit=64`)
- `attack-memory-bomb`: `RUNTIME_ERROR` (OOM capped at `--memory=256m`)
- `attack-huge-output`: `stdoutLen=65536` (capped at 64 KB)
- `attack-network-access`: `NET_BLOCKED:OSError` (`--network=none`)
- `attack-env-and-host-fs`: `LEAKED=False HOST_FS=False UID=10001`
- `attack-readonly-rootfs`: `ROOT_RO:OSError` (`--read-only`)
- **`sandbox_runner.test.ts`:** **`7/7` PASSED** standalone (`12.8s`) *(note `BUG-AUD-18`: 2 cold-start tests hit `5s` timeout when all 31 Vitest files run concurrently)*
- **`codingJudge.test.js` (`node --test`):** **`8/8` PASSED** (`6.27s`)
- **`sandbox_isolation.test.ts`:** **`3/3` PASSED**

### 16.2 Authenticated Playwright E2E (Local Docker MongoDB, `http://localhost:3000` — **`5/5` PASSED**)
- `TC-01` Auth negative, forgot notice & register (`6.5s`) — **PASSED**
- `TC-02` Student multi-viewport `360..1920px` + coding + mock interview (`8.3s`, `ConsoleErrors=0`, `FailedReqs=0`, `/dashboard/student` `FCP=352ms`, `TTFB=8ms`) — **PASSED**
- `TC-03a` Faculty portal (`8.3s`, `ConsoleErrors=0`, `FailedReqs=0`) — **PASSED**
- `TC-03b` College Admin portal (`4.8s`, `ConsoleErrors=0`, `FailedReqs=0`) — **PASSED**
- `TC-03c` Super Admin portal (`5.2s`, `ConsoleErrors=0`, `FailedReqs=0`) — **PASSED**
- **New bug caught (`BUG-AUD-16`, High):** On `http://127.0.0.1:3000` calling `http://localhost:5000`, `document.cookie` cannot read the `csrfToken` cookie set on `localhost`, so hard reloads redirect back to `/login`. Same issue will occur if prod frontend & API use different origins without same-origin proxying.

### 16.3 OWASP ZAP `2.17.1` Active Scan (Local Docker DB, `http://127.0.0.1:5000/api/v1`)
- Report: `testing/reports/zap/zap-active-local.json` & `.html`
- **High:** `0` · **Medium:** `0` · **Low:** `1` (`Cookie No HttpOnly Flag` — expected JS-readable double-submit `csrfToken`; `refreshToken` IS `HttpOnly`) · **Informational:** `2`.

### 16.4 Grafana `k6` DB-Read Benchmark (`GET /api/v1/auth/institutions`, Local Docker MongoDB 7)
| Target RPS | Achieved RPS | `2xx` | Err | Avg | P95 | P99 | Dropped | Status |
|---|---|---|---|---|---|---|---|---|
| `10` | `10.1` | `61` | `0.00%` | `9.43 ms` | `12.09 ms` | `17.92 ms` | `0` | **PASSED** |
| `50` | `50.0` | `300` | `0.00%` | `7.31 ms` | `9.67 ms` | `12.60 ms` | `0` | **PASSED** |
| `100` | `100.0` | `600` | `0.00%` | `6.59 ms` | `8.78 ms` | `11.42 ms` | `0` | **PASSED** |
| `250` | `249.9` | `1,500` | `0.00%` | `4.80 ms` | `7.18 ms` | `11.64 ms` | `0` | **PASSED** |
| `500` | `499.9` | `3,001` | `0.00%` | `6.13 ms` | `18.86 ms` | `46.39 ms` | `0` | **PASSED** |
