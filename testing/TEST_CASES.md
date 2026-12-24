# Swadhyayi Test Cases Execution Ledger

**Audit Date:** 2026-12-24  
**Branch / Commit:** `fix/audit-all` @ `45adce0` (+ uncommitted local rate-limiter removal)

| ID | Category | Test Case | Status | Evidence / Result |
|---|---|---|---|---|
| FE-01 | Frontend | `/login` loads with `<h1>` heading | **PASSED** | `h1Count=1`, `["Swadhyayi"]` |
| FE-02 | Frontend | `/login` has HTML `lang` attribute | **PASSED** | `lang="en"` |
| FE-03 | Frontend | `/login` zero broken images | **PASSED** | `brokenImgs=0` |
| FE-04 | Frontend | Self-hosted fonts loaded (no Google Fonts CDN) | **PASSED** | `IBM Plex Sans` loaded; 0 external font refs in `client/dist` |
| FE-05 | Frontend | `/register-student` renders with `<h1>` | **FAILED** | `h1Count=0` (`<h2>` used at line 79) |
| FE-06 | Frontend | `/register-institution` renders with `<h1>` | **FAILED** | `h1Count=0` |
| FE-07 | Frontend | Unknown route redirects cleanly to `/login` | **PASSED** | Redirected to `http://127.0.0.1:4173/login` |
| FE-08 | Frontend | Zero uncaught JS `pageerror`s | **PASSED** | `count=0` |
| FE-09 | Frontend | Zero browser console errors (public flows) | **PASSED** | `count=0` |
| FE-10 | Frontend | Forgot password link shows administrator notice | **PASSED** | Inline notice verified in `LoginPage.tsx:120-131` |
| FE-11 | Frontend | No demo credentials/quick-login in prod bundle | **PASSED** | 0 hits in `client/dist`; gated by `import.meta.env.DEV` |
| A11Y-01 | Accessibility | `/login` inputs have `id`/`name` | **PASSED** | `missing=0` |
| A11Y-02 | Accessibility | `/login` inputs have explicit `label[for]`/`aria-label` | **POTENTIAL ISSUE** | `remember-me` checkbox lacks explicit `label[for]` |
| A11Y-03 | Accessibility | Keyboard Tab moves focus on `/login` | **PASSED** | `activeElement=INPUT` |
| A11Y-04 | Accessibility | `/register-student` inputs have `id`/`name` | **PASSED** | `missing=0` |
| A11Y-05 | Accessibility | `/register-student` inputs have explicit `label[for]`/`aria-label` | **POTENTIAL ISSUE** | 2 missing: `College / University` select, `Semester` number input |
| A11Y-06 | Accessibility | `/register-institution` inputs have `id`/`name` | **PASSED** | `missing=0` |
| A11Y-07 | Accessibility | `/register-institution` inputs have `label[for]` | **PASSED** | `missing=0` |
| RESP-360 | Responsive | `/login` overflow check at `360x800` | **PASSED** | `scroll=360, client=360` |
| RESP-390 | Responsive | `/login` overflow check at `390x844` | **PASSED** | `scroll=390, client=390` |
| RESP-768 | Responsive | `/login` overflow check at `768x1024` | **PASSED** | `scroll=768, client=768` |
| RESP-1024 | Responsive | `/login` overflow check at `1024x768` | **PASSED** | `scroll=1024, client=1024` |
| RESP-1366 | Responsive | `/login` overflow check at `1366x768` | **PASSED** | `scroll=1366, client=1366` |
| RESP-1920 | Responsive | `/login` overflow check at `1920x1080` | **PASSED** | `scroll=1920, client=1920` |
| RESP-REG-360 | Responsive | `/register-student` overflow check at `360x800` | **PASSED** | `scroll=354, client=354` |
| BUILD-01 | Build | `client` production Vite build | **PASSED** | Built in `19.93s` |
| BUILD-02 | Build | `server` TypeScript build | **PASSED** | `tsc` exit 0 |
| UNIT-SRV | Backend | Server Vitest suite (excl. Docker sandbox & `codingJudge.test.js`) | **PASSED** | `30/30` files, `172/172` tests |
| UNIT-CLI | Frontend | Client Vitest suite | **PASSED** | `1/1` file, `2/2` tests |
| UNIT-PY | AI Engine | `avatar-engine` pytest suite | **PASSED** | `3/3` passed (`0.09s`) |
| UNIT-SBX | Backend | `sandbox_runner.test.ts` (live Docker) | **BLOCKED** | 7 failed with `SANDBOX_UNAVAILABLE` (fail-closed confirmed; Docker offline) |
| UNIT-CJ | Backend | `codingJudge.test.js` (`node --test`) | **FAILED / BLOCKED** | `7/8` passed; test #8 failed (`SANDBOX_UNAVAILABLE`); Vitest also mis-runs `.js` file |
| API-01 | Backend | `/api/v1/health` returns `200` | **PASSED** | `200 OK` (note: omits DB readiness!) |
| API-02 | Backend | 9 protected endpoints reject unauthenticated requests | **PASSED** | All returned `401` |
| API-03 | Backend | Unknown API route returns `404` | **PASSED** | `404` |
| API-04 | Backend | Oversized JSON body (`11 MB`) returns `413` | **FAILED** | Returned **`500 INTERNAL_SERVER_ERROR`** |
| API-05 | Backend | `/api/v1/auth/institutions` when DB offline | **FAILED** | Hung `10,000ms` buffering, then threw `MongooseError` |
| SEC-01 | Security | XSS string in `/login` email field does not execute | **PASSED** | `window.__xss_test === false` |
| SEC-02 | Security | Unauthenticated `/dashboard/student` redirects to `/login` | **PASSED** | Redirected to `/login` |
| SEC-03 | Security | JWT `alg:none` forgery rejected | **PASSED** | `401 UNAUTHORIZED` |
| SEC-04 | Security | NoSQL operator injection (`$ne`) in login rejected | **PASSED** | `400` Zod validation |
| SEC-05 | Security | Path traversal (`../` & `..\`) on `/interview/media/:jobId` rejected | **PASSED** | `400`, `leakedPkg: false` |
| SEC-06 | Security | Rate limiter enforcement on `/api/v1/auth/login` (35-request burst) | **FAILED** | `35 × 400`, **`0 × 429`** (rate limiters currently disabled) |
| SEC-07 | Security | CORS allows `localhost:3000`, blocks `evil.example.com` | **PASSED** | No `ACAO` header for evil origin |
| SEC-08 | Security | Helmet headers & CSRF `SameSite=Lax` cookie | **PASSED** | `X-Powered-By` removed; `XFO`, `XCTO`, `COOP`, `CORP`, `HSTS` present |
| SEC-09 | Security | `npm audit` server workspace | **PASSED** | `0` vulns |
| SEC-10 | Security | `npm audit` client workspace | **FAILED** | `1` moderate (`axios` `GHSA-26pv-57r2-4g6r`, CVSS `5.9`) |
| SEC-11 | Security | Secret pattern scan across tracked source/infra | **PASSED** | Only hit: gitignored `nginx/certs/key.pem` |
| SEC-12 | Security | Dangerous DOM/code-exec sinks scan | **PASSED** | `0` hits across `server/src` & `client/src` |
| SEC-13 | Security | OWASP ZAP 2.17.1 passive scan on API (`127.0.0.1:5000`) | **PASSED** | `0` alerts |
| SEC-14 | Security | OWASP ZAP 2.17.1 passive scan on Client (`127.0.0.1:4173`) | **POTENTIAL ISSUE** | `2` Medium CSP alerts + `1` Info |
| AUTH-E2E | Full-Stack | Authenticated Student/Faculty/Admin/Super CRUD + DB persistence | **BLOCKED** | Docker Desktop daemon offline (no local MongoDB/Redis) |
| DB-LIVE | Database | Live MongoDB `explain()` query plan & index verification | **BLOCKED** | Docker Desktop daemon offline |
| SBX-LIVE | Security | Live container breakout/fork-bomb/memory-bomb tests | **BLOCKED** | Docker Desktop daemon offline |
| LOAD-01 | Load | Progressive k6 `10 → 5,000 RPS` on stateless `/api/v1/health` (4 workers) | **PASSED** | Peak **`4,999.0 RPS`**, `0%` error, P95 `32.36 ms` |
| LOAD-02 | Load | Authenticated k6 MongoDB read/write load tests | **BLOCKED** | Docker Desktop daemon offline |
| LH-01 | Perf | Lighthouse CLI audit | **NOT TESTED** | `lighthouse` not installed locally in PATH |
