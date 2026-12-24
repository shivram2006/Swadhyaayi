# Swadhyayi Full Regression Report (Baseline vs `fix/no-docker`)

**Regression Date:** 2026-12-24  
**Baseline:** `fix/audit-all` @ `45adce0` (Docker offline, rate limiters temporarily disabled)  
**Latest Verified Code:** `fix/no-docker` @ `1a2176e` (Zero Docker, Render-ready)  
**Live Deployment Status:** **NOT YET DEPLOYED** (Render still serves the `2026-12-22` build — see [RENDER_INFRASTRUCTURE_REPORT.md](RENDER_INFRASTRUCTURE_REPORT.md))

## 1. Side-by-Side Comparison Matrix

| Check / Metric | Baseline (`45adce0`) | Latest Local (`fix/no-docker` @ `1a2176e`) | Change |
|---|---|---|---|
| **Server Build (`tsc`)** | PASS | PASS | Stable |
| **Client Build (`vite`)** | PASS (`19.93s`) | PASS (`17.61s`) | Improved (`-2.3s`) |
| **Server Vitest** | `30/31` files (`7` Docker fails + `codingJudge.test.js` mismatch) | **`32/32` files (`186/186` tests) PASS** | **FIXED** |
| **Client Vitest** | `2/2` PASS | `2/2` PASS | Stable |
| **Python `avatar-engine` pytest** | `3/3` PASS | `3/3` PASS | Stable |
| **`npm audit` (monorepo root)** | `1` moderate (`axios` CVSS `5.9`) | **`0` critical / `0` high / `0` moderate / `0` low** | **FIXED** |
| **Rate limiter (`LOAD_TEST=false`)** | **FAILED** (`35/35` → `400`, `0×429`) | **PASSED** (`10×401` → `2×429`, other email `401`) | **FIXED** |
| **Free-marks assessment defect** | **CRITICAL** (full marks on runner error / 0 cases) | **FIXED** (`PENDING_REVIEW`, `0 pts`, `"Result pending"`, idempotent regrade) | **FIXED** |
| **Oversized JSON (`11 MB`)** | **FAILED** (`HTTP 500`) | **PASSED** (`HTTP 413 PAYLOAD_TOO_LARGE`) | **FIXED** |
| **Student password policy** | **FAILED** (`min(6)`, uncapped) | **PASSED** (`min(8)`, max `72` UTF-8 bytes) | **FIXED** |
| **`/api/ready` & DB-down fail-fast** | **FAILED** (`10s` buffering hang → `MongooseError`) | **PASSED** (`/api/ready` `503`, data routes `503` in `1–3 ms`) | **FIXED** |
| **Headed Playwright `/register-student` `<h1>`** | **FAILED** (`h1Count=0`) | **PASSED** (`h1Count=1`) | **FIXED** |
| **Headed Playwright `/register-institution` `<h1>`** | **FAILED** (`h1Count=0`) | **PASSED** (`h1Count=1`) | **FIXED** |
| **Headed Playwright `label[for]` (`/login`, `/register-student`)** | **POTENTIAL ISSUE** (`missing=1`, `missing=2`) | **PASSED** (`missing=0`, `missing=0`) | **FIXED** |
| **Headed Playwright 6 viewports (`360`–`1920px`)** | `0px` overflow | `0px` overflow | Stable |
| **Headed Playwright JS `pageerror`s** | `0` | `0` | Stable |
| **Playwright E2E (temp `mongodb-memory-server`)** | **BLOCKED** (Docker offline) | **`9/9` PASSED** | **NEWLY VERIFIED** |
| **`Resume` compound index `explain()`** | **BLOCKED** (`0` explicit `.index()`) | **`IXSCAN` verified** (`institutionId_1_userId_1_updatedAt_-1`) | **FIXED** |
| **OWASP ZAP 2.17.1 passive (API `:5000`)** | `0` alerts | **`0` alerts** | Stable |
| **OWASP ZAP 2.17.1 passive (Client `:4173`)** | `2` Medium (`CSP wildcard`, `unsafe-inline`) + `1` Info | **`0` High/Med/Low + `1` Info** (`Modern Web Application`) | **IMPROVED** *(note: `style-src 'unsafe-inline'` still present for React)* |
| **Docker-free `k6` `/api/v1/auth/institutions` @ 2k RPS** | Not tested (Docker offline) | **3/3 × 60s PASS** (`1999.9–2000.0 RPS`, `0` fail, `0` drop, P95 `1.64–2.05 ms`) | **VERIFIED** |
| **Docker-free `k6` `/api/v1/coding?limit=20` (auth)** | Not tested (Docker offline) | **Clean ceiling `249.9 RPS`** (`0%` error, P95 `53.12 ms`; saturates `@500`) | **VERIFIED** |

## 2. Outstanding Items (Code vs Live Deployment)
1. **Local code (`fix/no-docker`):** All confirmed code bugs fixed and verified except `BUG-AUD-13` (local host PC Node `v20.18.1` < `>=20.19.0`) and `server/Dockerfile` retained per STOP rule until Render runtime is confirmed set to Node.
2. **Live Render site:** Still serving the **`2026-12-22`** build (`RND-01`), missing Render Static Site headers (`RND-02`), free-tier sleep (`RND-03`), cross-site cookie check (`RND-04`), and live `TRUST_PROXY_HOPS` validation (`RND-06`).
3. **Unmeasured:** Lighthouse Core Web Vitals (`lighthouse` CLI not in PATH), authenticated OWASP ZAP active scan, Atlas production data audit (`audit_pending_marks.js`).
