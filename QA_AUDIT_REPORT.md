# Swadhyayi — Hardening & Verification Audit Report

- **Branch:** `fix/audit-hardening` (no push performed; all changes committed per task)
- **Audit Date:** 2026-12-22
- **Environment:** Windows 11 (8 CPUs, 8 GB RAM), Node `v20.18.1` *(note: `mongoose@9.13.6` / `mongodb@7.9.1` emit `EBADENGINE` requesting Node `>=20.19.0`)*, Python `3.11.9`
- **Database Policy:** Zero tests, scans, or load tests were run against MongoDB Atlas. Only Task 2.7 touched Atlas to verify, back up (git-ignored), and delete orphaned subscription `6b06be43228945adab7a8c40` (`institutionId: 6b0537be3583bf14f57698d7`).
- **Readiness Verdict:** **Conditional — Not Yet Ready for Full Production Until Docker Sandbox, Razorpay Keys, and Local-DB Active Tests Complete** *(Codebase hardening, dependency audit, auth/CSRF, CSP, fonts, rate limiting, and unauthenticated frontend verification all pass cleanly.)*

---

## 1. Task Status Summary

| Task | Description | Status | Proof |
|---|---|---|---|
| 0 | Branch `fix/audit-hardening`, `docker-compose.dev.yml`, `docker/sandbox/Dockerfile`, `.env.example` | **Blocked (Docker)** | Commit `2a6d160`; Docker Desktop/WSL2 requires admin UAC + reboot (`testing/BLOCKED.md`). |
| 1.1 | Harden `SandboxRunner` to Docker-only (`503` fail-closed, never runs on host) | **Fixed (live Docker attack suite Blocked)** | Commit `4cf41d9`; `sandbox_isolation.test.ts` **3/3 pass**. Hardened flags: `--rm --network=none --user=10001:10001 --read-only --tmpfs /work:rw,exec,nosuid,nodev,size=64m --cap-drop=ALL --security-opt=no-new-privileges --memory=256m --cpus=0.5 --pids-limit=64`, zero host mounts/env vars, semaphore queue (`4`/`32`). |
| 1.2 | Upgrade vulnerable packages (`vitest`, `zod`, `mongoose`, `mongodb`, `tinypool`) | **Fixed** | Commit `b2dc157`; `vitest@4.1.12`, `zod@4.6.7`, `mongoose@9.13.6` (`mongodb@7.9.1`). `npm audit`: Server **`0/0/0/0`**, Client **`0/0/0/0`**. |
| 1.3 | Fix failing server tests (`assessment_ecosystem`, `subscription_ecosystem`, `sandbox_runner`, `codingJudge`) | **Fixed (Docker exec tests Blocked)** | Commit `2c3b170`; `assessment_ecosystem` **10/10 pass** (updated stale faculty cohort mocks without weakening prod checks); `subscription_ecosystem` **8/8 pass**. Live execution tests in `sandbox_runner.test.ts` (7) and `codingJudge.test.js` #8 fail cleanly with `503 SANDBOX_UNAVAILABLE` until Docker is installed. |
| 2.4 | Real Razorpay order & raw-body HMAC webhook flow | **Fixed (live keys pending)** | Commit `5efc02a`; server-calculated pricing, `PaymentOrder` + `WebhookEvent` idempotency, raw-body `timingSafeEqual` HMAC-SHA256, ownership check, prod `402` lockout. `payment_razorpay.test.ts` **7/7 pass**. |
| 2.5 | Strict CSP on `client/public/_headers` & `client/vercel.json` | **Fixed** | Commit `0bf7654`; kept `X-Frame-Options: SAMEORIGIN`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`. |
| 2.6 | Redis-backed rate limiting (user/IP key, `trust proxy`, `LOAD_TEST` bypass ignored in prod) | **Fixed** | Commit `cab5fde`; `rate-limit-redis@4.2.1` + `ioredis`; `api` (300/15m), `auth` (10/15m), `codeexec` (20/m); `RATE_LIMIT_FAIL_CLOSED` documented. `rate_limiters.test.ts` **3/3 pass**. |
| 2.7 | Orphaned subscription `6b0537be3583bf14f57698d7` (Atlas) | **Fixed** | Commit `f041611`; confirmed `INST_EXISTS: false` (`subId: 6b06be43228945adab7a8c40`), exported to git-ignored `backups/orphan_sub_6b0537be3583bf14f57698d7.backup.json`, deleted **`1`** record. |
| 2.8 | Confirm no demo credentials in production `dist/` | **Fixed / Verified** | Rebuilt `client/dist/`; grep for `Password@123`, `student1@nit.ac.in`, `Demo quick-login` returned **0 matches**. Verified live in Chromium, Firefox, and Edge. |
| 3.9 | HttpOnly/Secure/SameSite refresh cookie + rotation + CSRF + in-memory access token | **Fixed** | Commit `3127087`; zero tokens in `localStorage`; refresh token HttpOnly cookie-only (`Path=/api/v1/auth`, `SameSite=Lax`, `Secure` in prod); timing-safe double-submit `X-CSRF-Token`. `auth_cookie_csrf.test.ts` **4/4 pass**. |
| 3.10 | `React.lazy()` + `Suspense` route code splitting | **Fixed** | Commit `56e2f13`; login initial JS reduced **`813.53 kB → 372.17 kB` (`-54.3%` raw)**; gzip **`209.15 kB → 117.99 kB` (`-43.6%`)**; `index` chunk **`531.36 kB → 90.02 kB` (`-83.1%`)**. Browser-measured `LOGIN_JS_DECODED_BYTES=372178`. |
| 3.11 | Persist AI Mock Interview results in MongoDB with ownership checks | **Fixed** | Commit `b530c1f`; added `MockInterviewResult` model, saved on `/evaluate`, added `GET /results`, `GET/DELETE /results/:resultId` scoped to `userId` + `institutionId`. `interview_results.test.ts` **3/3 pass**. |
| 3.12 | Bind Vite dev server to `127.0.0.1` | **Fixed** | Commit `dde3920`; `server.host: '127.0.0.1'` in `client/vite.config.ts`. |
| 3.13 | `avatar-engine` isolated venv + `pytest` passing | **Fixed** | Commit `38bcd6b`; created `avatar-engine/.venv` (`pytest 9.2.0`, git-ignored) + `tests/test_avatar_core.py` (**3/3 pass**). |
| 4.14 | Self-host Google Fonts & tighten CSP | **Fixed** | Commit `0104018`; bundled `@fontsource/ibm-plex-sans` & `@fontsource/jetbrains-mono` (400/500/600); removed Google Fonts links & CSP origins. Resolves `BUG-ENT-06` (SRI). |
| 4.15 | Fix form `id`/`name` warnings | **Fixed** | Commits `f6855a6`, `3d44239`; added deterministic `id` and `name` to **96** `<input>`/`<select>`/`<textarea>` controls across **20** TSX files (`0` missing on `/login` in all 3 browsers). |
| 4.16 | Remaining bug register items (`BUG-ENT-10`) | **Fixed** | Commit `45d8b4c`; deduplicated `Aarav Patel` in `server/src/scripts/seed.ts` (renamed `student@nit.ac.in` to `Rohan Mehta`) and fixed rank values `#1/#2/#3`. |

---

## 2. Phase 5 Sequential Verification Results (Current Run Only)

### 5a. Type Check & Production Builds
- `server` (`tsc`): **EXIT 0**
- `client` (`tsc && vite build`): **EXIT 0** (`15.86s`, self-hosted `.woff2`/`.woff` assets bundled, `index-CmsAoPuj.js` `90.02 kB` / `27.22 kB` gzip)

### 5b. Automated Test Suites
- **Server Vitest** (`--exclude tests/codingJudge.test.js`): **`30/31` files passed · `170/177` tests passed** *(all `7` failures are `sandbox_runner.test.ts` throwing `503 SANDBOX_UNAVAILABLE` because Docker Desktop is absent)*
- **`server/tests/codingJudge.test.js`** (`node --test`): **`7/8` passed** *(#8 fails with `503 SANDBOX_UNAVAILABLE` because Docker Desktop is absent)*
- **`avatar-engine` `pytest`**: **`3/3` passed (`0.09s`)**

### 5c. Playwright Verification (`vite preview` at `http://127.0.0.1:4173`, Zero Atlas Traffic)
| Browser | Test | Duration | JS Decoded Bytes (`/login`) | Result |
|---|---|---|---|---|
| Chromium `1260` | `prod-build-unauth.spec.ts` | `6.2s` | `372,178` | **PASS** |
| Firefox `162.0.1` | `prod-build-unauth.spec.ts` | `8.3s` | `372,178` | **PASS** |
| Microsoft Edge | `prod-build-unauth.spec.ts` | `4.5s` | `372,178` | **PASS** |

- Confirmed live in all 3 browsers: strict CSP without Google Fonts, `X-Frame-Options: SAMEORIGIN`, `nosniff`, zero demo creds, `0` form controls missing `id`/`name`, `0` `localStorage` tokens, `0` horizontal overflow (`360px` & `1440px`), `0` console/CSP errors.
- Authenticated tests (`TC-02`, split `TC-03a/b/c` in `testing/playwright/tests/enterprise-audit.spec.ts`) are **Blocked** pending local MongoDB container (never run against Atlas).

### 5d. `npm audit`
- **Server:** `{"info":0,"low":0,"moderate":0,"high":0,"critical":0,"total":0}`
- **Client:** `{"info":0,"low":0,"moderate":0,"high":0,"critical":0,"total":0}`

### 5e. OWASP ZAP `2.17.1` Passive Scan (`http://127.0.0.1:4173`)
- Report: `testing/reports/zap/zap-passive-prod.json` & `.html` (`19` URLs spidered)
- **High:** `0` · **Low:** `0` · **Medium:** `2` *(both CSP nuance notes)* · **Informational:** `1` (`Modern Web Application`)
  - `CSP: Wildcard Directive` (`https:` in `img-src`, `https://*.onrender.com` in `connect-src`/`media-src` — replace with exact prod API origin)
  - `CSP: style-src unsafe-inline` (needed for React inline style props)
- **Resolved from prior audit:** `CSP Header Not Set`, `Sub Resource Integrity Attribute Missing` (Google Fonts), `Missing Anti-clickjacking Header`, `X-Content-Type-Options Header Missing`.
- **Active scan:** **Blocked** pending local MongoDB/Docker stack (`testing/security/zap-active-staging.yaml`).

### 5f. Lighthouse (`/login`, `http://127.0.0.1:4173/login`)
- Report: `testing/reports/lighthouse-login.json`
- **Scores:** Performance **`94`** · Accessibility **`100`** · Best Practices **`100`** · SEO **`91`**
- **Core Web Vitals:** FCP **`2.4 s`** · LCP **`2.4 s`** · CLS **`0`** · TBT **`120 ms`** · Speed Index **`2.4 s`**
- `/dashboard/student` Lighthouse: **Blocked** pending local MongoDB container.

### 5g. Grafana `k6 v2.4.0` (`/api/v1/health`, Isolated Local App, Zero Atlas Traffic)
| Run | Target | Total Reqs | Achieved Avg RPS | `2xx` | `429` | Errors | Dropped | Avg | P95 |
|---|---|---|---|---|---|---|---|---|---|
| `LOAD_TEST=true` (bypass ON) | `10 → 500 RPS` ramp | `6,949` | `210.6 RPS` (peak `500`) | **`6,949`** | `0` | `0` | `0` | `1.10 ms` | **`2.26 ms`** |
| `LOAD_TEST=false` (bypass OFF) | `120 RPS` × `5s` burst | `601` | `120.1 RPS` | **`299`** *(+1 readiness = exact `300` cap)* | **`302`** | `0` | `0` | `1.20 ms` | **`2.07 ms`** |

- DB-read endpoint k6 benchmark: **Blocked** pending local MongoDB container.

---

## 3. Source Changes (Commits on `fix/audit-hardening`)
1. `2a6d160` — `docker-compose.dev.yml`, `docker/sandbox/Dockerfile`, `.env.example`, trackers
2. `4cf41d9` — Docker-only `SandboxRunner` (`503` fail-closed), `ServiceUnavailableError`, `sandbox_isolation.test.ts`
3. `b2dc157` — Upgraded `vitest@4.1.12`, `zod@4.6.7`, `mongoose@9.13.6`; Zod v4 compatibility in `validateRequest.ts` & `resume.schema.ts`
4. `2c3b170` — Updated stale faculty cohort mocks in `assessment_ecosystem.test.ts`
5. `5efc02a` — Razorpay order flow, raw-body HMAC webhook, idempotency, prod `402` lockout, `payment_razorpay.test.ts`
6. `0bf7654` — Strict CSP headers in `client/public/_headers`, `client/vercel.json`, `client/vite.config.ts`
7. `cab5fde` — Redis-backed rate limiters (`rateLimiters.ts`), `LOAD_TEST` prod lockout, `rate_limiters.test.ts`, `.gitignore` backup rules
8. `f041611` — Task 2.7 orphan subscription backup & delete proof + Task 2.8 dist verification
9. `3127087` — HttpOnly/Secure/SameSite refresh cookie, double-submit CSRF, in-memory access token (`AuthContext.tsx`), `auth_cookie_csrf.test.ts`
10. `56e2f13` — `React.lazy()` + `Suspense` route splitting in `client/src/App.tsx`
11. `b530c1f` — `MockInterviewResult` model, scoped `GET/DELETE /results`, `interview_results.test.ts`
12. `dde3920` — Vite dev server bound to `127.0.0.1`
13. `38bcd6b` — `avatar-engine` pytest unit tests (`test_avatar_core.py`) + isolated `.venv`
14. `0104018` — Self-hosted `@fontsource` fonts + removed Google Fonts from HTML & CSP
15. `f6855a6` & `3d44239` — Deterministic `id`/`name` on `96` form controls across `20` TSX files; `.venv/` git-ignored
16. `45d8b4c` — Deduplicated `Aarav Patel` seed user & fixed rank values in `server/src/scripts/seed.ts`

---

## 4. Remaining Actions for You (Before Production Cutover)
1. **Install Docker Desktop (WSL2 backend)** — requires admin UAC + reboot. Then run:
   - `docker build -t swadhyayi-sandbox:1.0 docker/sandbox`
   - `docker compose -f docker-compose.dev.yml up -d`
   - Re-run `sandbox_runner.test.ts`, `codingJudge.test.js`, authenticated Playwright (`TC-02`, `TC-03a/b/c`), `zap-active-staging.yaml`, Lighthouse `/dashboard/student`, and k6 DB-read benchmark.
2. **Upgrade Node.js** from `v20.18.1` → `>=20.19.0` (or Node 22 LTS) to satisfy `mongoose@9.13.6` / `mongodb@7.9.1` engine requirements.
3. **Add Environment Variables** in Render / production (names in `.env.example`):
   - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
   - `REDIS_URL`, `RATE_LIMIT_FAIL_CLOSED=true` (recommended for multi-replica prod)
   - `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` (strong random values)
   - Replace `https://*.onrender.com` in frontend CSP with your exact production API origin.
4. **Re-seed** clean dev/staging DBs with `npm run seed --workspace=server` to pick up the deduplicated `Rohan Mehta` seed user (`BUG-ENT-10`).
5. **Review & merge** `fix/audit-hardening` into `main` when ready (nothing has been pushed).
