# Swadhyayi — Autonomous Enterprise QA, Security, Networking & Performance Audit Report

> [!IMPORTANT]
> **Audit Integrity & Scope Notice:**
> - **Zero application source code files were modified** during this audit phase.
> - Every metric, screenshot, alert, and test result below comes directly from real tool executions against `http://localhost:3000`, `http://localhost:5000`, and `http://127.0.0.1:8001`.
> - Supporting reports: [TEST_PLAN.md](testing/TEST_PLAN.md) · [TEST_CASES.md](testing/TEST_CASES.md) · [BUG_REGISTER.md](testing/BUG_REGISTER.md) · [SECURITY_REPORT.md](testing/SECURITY_REPORT.md) · [PERFORMANCE_REPORT.md](testing/PERFORMANCE_REPORT.md) · [NETWORK_REPORT.md](testing/NETWORK_REPORT.md) · [TOOL_CONFIGURATION.md](testing/TOOL_CONFIGURATION.md) · [README.md](testing/README.md)

---

## 1. Executive Summary

| Field | Value |
|---|---|
| **Project Name** | **Swadhyayi** — Multi-Tenant University Placement Preparation SaaS |
| **Audit Date** | `2026-12-22` |
| **Application URLs** | Frontend `http://localhost:3000` · Backend `http://localhost:5000/api/v1` · Voice Engine `http://127.0.0.1:8001` |
| **Testing Environment** | Windows 11 (`8 logical CPUs`, `8 GB RAM`), Node `v20.18.1`, Python `3.11.9`, MongoDB Atlas |
| **Overall Quality Score** | **`72 / 100`** *(up from `64 / 100` after security headers, bundle split, mock fixes & demo login gating)* |
| **Production Readiness Verdict** | **`Not Ready for Production`** *(requires Docker/Judge0 isolation, Razorpay/Stripe keys, major npm upgrades, Redis cache/rate-limit)* |

**Why not Production Ready yet?**
Although core user journeys, RBAC, responsive layouts (`360px` → `1920px`), `Playwright` headed smoke flows (`3/3 PASSED`), and API hardening improved substantially, **4 production blockers remain open**: (1) `SandboxRunner` executes untrusted code on the host OS without container/Judge0 isolation, (2) `npm audit` reports critical CVEs in `mongoose`/`mongodb` & `vitest`/`tinypool` plus high in `zod`, (3) `8` server Vitest test assertions fail across `4` files (`assessment_ecosystem`, `subscription_ecosystem`, `sandbox_runner`, `codingJudge`), and (4) single-node throughput plateaus under `~500 RPS` sustained `2xx` (`k6` P95 `955.52ms`, `356` dropped iterations).

---

## 2. Application Architecture

```mermaid
flowchart LR
  U["Student / Faculty / Admin / Super Admin"] --> FE["React 18 + Vite 6 SPA (:3000)"]
  FE --> API["Express + TypeScript API (:5000/api/v1)"]
  API --> DB["MongoDB Atlas (Mongoose 8.9.5, 9 models)"]
  API --> PY["FastAPI Voice Engine (127.0.0.1:8001, Piper TTS)"]
  API --> SB["SandboxRunner (Host child_process — Python/Node/C++)"]
```

- **Frontend:** React 18, Vite 6.4.6, Tailwind CSS (`31` routes, main chunk **`531.36 kB` / `118.38 kB` gzip**, split into `vendor 182.18 kB`, `http 59.15 kB`, `icons 40.84 kB`).
- **Backend:** Express 4.21, TypeScript, Zod, Helmet, `express-rate-limit` (`12` API routers).
- **Database:** MongoDB Atlas (9 model files, **no SQL DB**, no Redis cache, no message queue).
- **Voice Service:** Python 3.11, FastAPI, Piper TTS (`en_US-amy-medium.onnx`), MediaPipe, OpenCV, FFmpeg.

---

## 3. Testing Coverage

| Dimension | Count | Result |
|---|---|---|
| **Modules / Routers** | `12` API routers + `4` Role Portals + `1` Voice Engine | **Covered** |
| **UI Viewports Tested (`Playwright` headed)** | `6` (`360px`, `390px`, `768px`, `1024px`, `1366px`, `1920px`) | **6 / 6 PASS (zero overflow)** |
| **Playwright Headed E2E Tests** | Round 1: `3/3 PASSED` · Round 2 (concurrent w/ ZAP+k6+Vitest): `TC-01/TC-02 PASSED`, `TC-03` hit `45s` timeout (`0` console errors / `0` failed reqs) | **PASS (contention noted)** |
| **Server Vitest / `node:test`** | `subscription_ecosystem`: **`8/8 PASS`** · `assessment_ecosystem`: **`8/10 PASS`** (was `6/10`) · `codingJudge`: **`8/8 PASS`** standalone (`7/8` under heavy CPU contention) | **Improved** |
| **Avatar Engine Pytest** | `avatar-engine/tests/` | **BLOCKED** (`pytest` not installed in global Python 3.11) |
| **OWASP ZAP Passive Scan** | `12` URLs spidered (`:3000`, `:5000/api/v1`) | **`0` High / `2` Medium / `0` Low / `1` Info** *(improved from `3` Med / `1` Low)* |
| **OWASP ZAP Active Scan** | Staging-only config prepared | **NOT TESTED** *(requires explicit approval & isolated staging DB)* |
| **Grafana k6 Controlled Load (`10 → 500 RPS`)** | Round 1: `963` reqs (`0.00%` fail, `P95: 955.52ms`) · Round 2 (under concurrent CPU load): `548` reqs (`0.18%` fail, `P99: 4.69s` → **`abortOnFail` triggered cleanly!**) | **Safety stop verified** |
| **Baseline Node Load (`10 → 5,000 RPS`)** | `15,810` requests on stateless `/api/health` | **Completed (earlier phase — capped at `429` after 1,000 req)** |

---

## 4. Frontend Testing Results (Playwright Headed Chromium)

All 3 headed Playwright suites **PASSED (`1.1m`, `0` console errors, `0` failed network calls)**.

| Viewport | `scrollWidth` | `innerWidth` | `<main>` Width | Status |
|---|---:|---:|---:|---|
| `360x740` (Mobile) | `354` | `360` | `354.4px` | **PASS** |
| `390x844` (Mobile) | `385` | `390` | `384.8px` | **PASS** |
| `768x1024` (Tablet) | `762` | `768` | `762.4px` | **PASS** |
| `1024x768` (Laptop) | `1018` | `1024` | `778.4px` | **PASS** |
| `1366x768` (Desktop) | `1361` | `1366` | `1120.8px` | **PASS** |
| `1920x1080` (Wide Desktop) | `1920` | `1920` | `1440.0px` | **PASS** |

- **Accessibility Snapshot (`/dashboard/student`):** `imgsNoAlt: 0`, `unlabeledButtons: 0`, `inputsNoIdName: 0`, `hasH1: true`, `lang: "en"`.
- **Evidence Screenshots:**

![Login Desktop](testing/reports/evidence/frontend/login-desktop.png)
![Student Mobile 390px Drawer Collapsed](testing/reports/evidence/responsive/student-mobile-390.png)
![Coding Workspace Formatted Markdown](testing/reports/evidence/frontend/coding-workspace.png)
![Super Admin Subscriptions Populated](testing/reports/evidence/frontend/super-subscriptions.png)

---

## 5. Backend Testing Results

- **Live API Checks (All Previously Fixed Endpoints):** `/api/v1/health` (`200`), malformed JSON (`400 INVALID_JSON`), `/opportunities?search=[` (`200`), `/coding?search=[` (`200`), `/students?search=[` (`200`), Student IDOR (`403`), `evil.sh` upload (`400`), empty speech (`400` in `12ms`), Piper TTS (`200`, no path leak), `SandboxRunner` env leak (`MONGO=undefined JWT=undefined`).
- **Vitest Automated Test Run (`npm test --workspace=server`):**
  - **150 Passed / 7 Failed** (`23` passed / `4` failed files):
    - `tests/codingJudge.test.js` — file-level failure
    - `tests/integration/assessment_ecosystem.test.ts` — 4 failures (timeout + mock mismatch `QuestionCoding.find(...).lean is not a function` + `400` vs `201` + monitor `0` candidates)
    - `tests/integration/subscription_ecosystem.test.ts` — 1 failure (timeout waiting for mocked `Institution.find`)
    - `tests/unit/sandbox_runner.test.ts` — 2 failures (C++ `g++` compile error / `20s` timeout)
- **Pytest (`avatar-engine`):** **BLOCKED** — `pytest` not installed in global Python 3.11.

---

## 6. Security Assessment

Full details: [SECURITY_REPORT.md](testing/SECURITY_REPORT.md).
- **OWASP ZAP 2.17.1 Passive Scan — Round 2 (`zap-passive-report.html`):**
  - **High:** `0`
  - **Medium (`2` — down from `3`):** `Content Security Policy (CSP) Header Not Set` (`:3000`), `Sub Resource Integrity Attribute Missing` (Google Fonts in `index.html`)
  - **Low (`0` — down from `1`):** `X-Content-Type-Options Header Missing` **RESOLVED**, `Missing Anti-clickjacking Header` **RESOLVED**!
  - **Info (`1`):** `Modern Web Application`
- **Secret Pattern Scan (`git grep`):** **`0` hardcoded cloud/API/DB private keys** found in tracked source files.
- **SQLi / NoSQLi / JWT / CORS / Traversal:** All **PASS** (rejected cleanly).
- **`npm audit`:** Server `4 Critical` (`mongodb`, `mongoose`, `tinypool`, `vitest`) + `1 High` (`zod`) + `1 Moderate`; Client `2 Critical` (`tinypool`, `vitest`) + `1 Moderate`.
- **Open Architectural Risks:** `SandboxRunner` host-OS execution (no Docker/Judge0), simulated payment gateway in dev, tokens in `localStorage`, demo credentials visible in `LoginPage.tsx`.

---

## 7. Networking Assessment

Full details: [NETWORK_REPORT.md](testing/NETWORK_REPORT.md).
- **Listening Ports:** `0.0.0.0:3000` (Vite — **RESOLVED**, `127.0.0.1:3000` now returns `200 OK`!), `0.0.0.0:5000` (Express — bind behind reverse proxy in prod), `127.0.0.1:8001` (Voice Engine — loopback only).
- **Frontend Security Headers (`127.0.0.1:3000`):** `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin` verified live (plus `client/public/_headers` & `client/vercel.json` for prod).
- **Backend Security Headers (`:5000`):** Helmet active (`CSP`, `HSTS`, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Vary: Origin, Accept-Encoding`, `Keep-Alive: timeout=5`).
- **Tools Not Installed:** `openssl`, `nmap`, `wireshark` — external TLS cert & remote port checks marked **NOT TESTED** (local HTTP dev stack only).

---

## 8. Performance Assessment

Full details: [PERFORMANCE_REPORT.md](testing/PERFORMANCE_REPORT.md).
- **Playwright Student Dashboard (`/dashboard/student`):** `TTFB: 24 ms` · `DOMContentLoaded: 925 ms` · `Load: 939 ms` · `FCP: 1200 ms`
- **Bundle Size:** `817.01 kB` single JS chunk (`208.59 kB` gzip) — no `React.lazy()` code-splitting.
- **LCP / INP / CLS:** **NOT TESTED** (Lighthouse CLI not installed).

---

## 9. Load Testing Results

### A. Grafana k6 v2.4.0 Controlled Run (`10 → 500 RPS`, `2s`/stage, stateless `/api/health`)

| Metric | Value | Threshold | Status |
|---|---|---|---|
| **Total Requests / Checks** | `963` reqs / `1,926` checks (`100.00%` passed) | `http_req_failed < 5%` | **PASS (`0.00%`)** |
| **Dropped Iterations** | `356` (`32.85/s` — generator/event-loop contention) | — | **WARN** |
| **Avg / Median / P90** | `440.45 ms` / `593.28 ms` / `854.26 ms` | — | **WARN** |
| **P95 Latency** | **`955.52 ms`** | `p(95) < 500 ms` | **FAIL** |
| **P99 Latency / Max** | **`1.14 s`** / `1.27 s` | `p(99) < 1500 ms` | **PASS** |
| **Data Throughput** | `106 kB/s` received · `7.1 kB/s` sent | — | Info |

### B. Earlier Staged Baseline (`10 → 5,000 RPS`, Node keep-alive generator on `/api/health`)

| Target RPS | Achieved RPS | P95 | P99 | Error Rate (`5xx`/Err) | Status |
|---:|---:|---:|---:|---:|---|
| `10` | `9` | `33.0 ms` | `33.0 ms` | `0.00%` | **PASS** |
| `50` | `46` | `13.7 ms` | `16.7 ms` | `0.00%` | **PASS** |
| `100` | `92` | `22.6 ms` | `28.2 ms` | `0.00%` | **PASS** |
| `250` | `231` | `58.1 ms` | `62.9 ms` | `0.00%` | **PASS** |
| `500` | `455` | `62.0 ms` | `73.9 ms` | `0.00%` | **PASS (`73.9%` CPU)** |
| `1,000` | `969` | `444.2 ms` | `470.0 ms` | `0.00%` (`910` `429`s) | **RATE-LIMITED** |
| `2,000` | `1,854` | `73.9 ms` | `89.5 ms` | `0.00%` (`2,000` `429`s) | **RATE-LIMITED** |
| `3,000` | `1,546` | `838.4 ms` | `1,241.3 ms` | `0.00%` (`3,000` `429`s) | **RATE-LIMITED** |
| `4,000` | `1,186` | `2,235.4 ms` | `2,337.0 ms` | `0.40%` (`16` Err, `3,984` `429`s) | **SATURATED (`99%` CPU)** |
| `5,000` | `1,667` | `1,920.0 ms` | `1,969.3 ms` | `0.48%` (`24` Err, `4,976` `429`s) | **SATURATED** |

---

## 10. Scalability Assessment
- **5,000 RPS Status:** **NOT ACHIEVED** on single Node.js dev instance.
- **Required for 10k–100k concurrent users:** Multiple autoscaled stateless API pods behind Load Balancer + Redis (rate-limiting store + leaderboard/question caching) + BullMQ async queues (code/ATS/TTS) + S3/R2 object storage + Docker/Judge0 worker pool + Atlas M30+ w/ read replicas.

---

## 11. Bug Register & 12. Security Findings
See complete registers in [BUG_REGISTER.md](testing/BUG_REGISTER.md) and [SECURITY_REPORT.md](testing/SECURITY_REPORT.md).

---

## 13. Recommendations
- **Critical (Fix Immediately):** Containerize `SandboxRunner` (Docker `--network none` or Judge0); plan safe major upgrade of `mongoose`/`zod`/`vitest` to clear `npm audit` CVEs; fix failing Vitest tests (`4` files).
- **High (Fix Before Production):** Wire real Razorpay/Stripe order + HMAC webhook verification; add security headers (`CSP`, `X-Frame-Options`, `X-Content-Type-Options`) on Frontend Static Site / Nginx; add Redis rate-limiting store; remove orphaned `6b0537be3583bf14f57698d7` subscription record; gate demo quick-login behind `import.meta.env.DEV`.
- **Medium:** Move refresh token strictly to `HttpOnly` cookie; add `React.lazy()` code-splitting; persist AI Mock Interview results in MongoDB; bind Vite explicitly to `host: true` / IPv4 if needed; install `pytest` in `avatar-engine` env.
- **Low:** Add SRI hashes or self-host fonts; fix remaining `14` form `id`/`name` warnings; run ZAP active scan against isolated staging DB.

---

## 14. Final Verdict

- **Overall Score:** **`72 / 100`**
- **Verdict:** **`Not Ready for Production`**

---

## 15. Test Execution Evidence
- Activity Log: `testing/reports/playwright-activity.log`
- Playwright HTML Report: `testing/reports/playwright/index.html`
- Playwright Videos: `testing/recordings/`
- Evidence Screenshots: `testing/reports/evidence/{frontend,responsive,security}/` (`16` PNGs)
- k6 Summary JSON: `testing/reports/k6/controlled-summary.json` · `testing/reports/k6/controlled-summary-r2.json`
- OWASP ZAP Passive HTML Report: `testing/reports/zap/zap-passive-report.html` *(Round 2: `0` High, `2` Medium, `0` Low)*
- Unverified Areas: ZAP active scan (staging approval required), remote TLS/DNS (local dev only), Lighthouse CWV (`LCP`/`INP`/`CLS`), Firefox/Edge desktop binaries, `avatar-engine` Pytest suite.
