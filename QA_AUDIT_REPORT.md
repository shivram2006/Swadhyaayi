# Swadhyayi — Complete Enterprise QA, Security, Performance & Render Infrastructure Audit Report

> **Audit Mode:** Read-only regression audit (zero application source changes during this pass).  
> **Supporting Documents:** [RENDER_INFRASTRUCTURE_REPORT.md](testing/RENDER_INFRASTRUCTURE_REPORT.md) · [REGRESSION_REPORT.md](testing/REGRESSION_REPORT.md) · [BUG_REGISTER.md](testing/BUG_REGISTER.md) · [SECURITY_REPORT.md](testing/SECURITY_REPORT.md) · [PERFORMANCE_REPORT.md](testing/PERFORMANCE_REPORT.md) · [NETWORK_REPORT.md](testing/NETWORK_REPORT.md) · [TEST_PLAN.md](testing/TEST_PLAN.md) · [TEST_CASES.md](testing/TEST_CASES.md) · [TOOL_CONFIGURATION.md](testing/TOOL_CONFIGURATION.md)

---

## 1. Executive Summary

| Field | Value |
|---|---|
| **Project** | Swadhyayi — Multi-Tenant Placement Preparation & Technical Skill SaaS |
| **Audit Date** | 2026-12-24 (Post-remediation full regression + live Render read-only audit) |
| **Local Audited Branch** | `fix/no-docker` @ `1a2176e` (**not pushed / not deployed yet**) |
| **Live Render Services** | Frontend `https://swadhyaayi-1-521o.onrender.com` · Backend `https://swadhyayi-backend.onrender.com` · Voice `https://swadhyayi-voice.onrender.com` |
| **Local Score (`fix/no-docker`)** | **`90 / 100`** (all unit/integration/E2E/audit/ZAP-passive/rate-limit/free-marks checks passing locally without Docker) |
| **Live Render Verdict** | **`Not Ready for Production` (until deployed)** — Render is still serving the stale **`2026-12-22`** build and lacks Static Site CSP/frame headers (`RND-01`, `RND-02`) |

---

## 2. Architecture (No Docker — Render Native)

- **Frontend:** React 18 + Vite 6 + Tailwind on **Render Static Site** (Cloudflare CDN, `HTTP/3`, self-hosted `@fontsource/ibm-plex-sans` & `@fontsource/jetbrains-mono`, lazy-loaded routes).
- **Backend:** Express + TypeScript + Zod on **Render Web Service** (`cluster.SCHED_RR`, Helmet, CORS, shared-lab rate limiters, `/api/health`, `/api/ready`, `/api/v1/features`, `CodeExecutor` `disabled` | `judge0`).
- **Database:** External MongoDB Atlas (local tests use `mongodb-memory-server@12.1.0` — zero Docker required).
- **Optional Cache / Voice:** Optional Redis (`REDIS_URL`), separate Render Voice Engine (`swadhyayi-voice.onrender.com`).

---

## 3. Regression Results (Local `fix/no-docker` @ `1a2176e`)

Full before/after matrix: [testing/REGRESSION_REPORT.md](testing/REGRESSION_REPORT.md)

- **Builds:** `server` (`tsc`) **PASS** · `client` (`tsc && vite build`, `17.61s`) **PASS**.
- **Tests:** Server Vitest **`32/32` files (`186/186` tests) PASS** · Client Vitest **`2/2` PASS** · Python `avatar-engine` pytest **`3/3` PASS**.
- **`npm audit` (monorepo root):** **`0` critical / `0` high / `0` moderate / `0` low**.
- **Headed Playwright Regression (`run-live-audit.mjs`, visible Chromium):**
  - `FE-01..08`, `A11Y-01..07`, `RESP-360..1920`, `RESP-REG-360`, `SEC-FE-01..02`: **ALL PASSED** (`h1Count=1` on `/login`, `/register-student`, `/register-institution`; `missing=0` explicit `label[for]` on all 3 pages; `0px` horizontal overflow; `0` JS `pageerror`s).
  - `FE-09`: `2` console errors — both are the expected instant **`503 DATABASE_UNAVAILABLE`** (`1–3 ms`) responses on `/api/v1/auth/institutions` while testing the preview build without MongoDB (no more `10s` hang!).
- **Playwright Docker-Free E2E (`phase7-e2e-nodocker.mjs`):** **`9/9` PASSED** (Resume `IXSCAN`, student login, reload persistence, coding disabled notice + disabled buttons, assessment submission `"Result pending"` with `0 pts`, faculty results, admin dashboard).
- **OWASP ZAP 2.17.1 Passive Regression Scan:**
  - `http://127.0.0.1:5000` (API): **`0` alerts**
  - `http://127.0.0.1:4173` (Client preview): **`0` High/Medium/Low**, `1` Info (`Modern Web Application`). Raw JSON: `testing/reports/zap/zap-audit-passive.json`.

### Verified Evidence Screenshots

![Login Desktop 1366x768](testing/reports/evidence/frontend/login-desktop-1366.png)

![Student Registration Updated — h1, Title Case, Min 8 Chars](testing/reports/evidence/frontend/register-student.png)

![Coding Disabled Mode — Graceful Notice & Disabled Actions](testing/reports/evidence/phase7/coding-disabled.png)

![Assessment Submitted — Result Pending (No Free Marks)](testing/reports/evidence/phase7/assessment-result-pending.png)

![Login Mobile 360x800](testing/reports/evidence/responsive/login-360x800.png)

---

## 4. Live Render Infrastructure Audit Findings

Full details: [testing/RENDER_INFRASTRUCTURE_REPORT.md](testing/RENDER_INFRASTRUCTURE_REPORT.md)

1. **`RND-01` (Critical):** Live Render still serves the **`2026-12-22`** build (`/api/ready` → `404`, `/api/v1/features` → `404`). Deploy `fix/no-docker` immediately after review.
2. **`RND-02` (High):** Live Render Static Site lacks **`Content-Security-Policy`**, **`X-Frame-Options`**, **`Referrer-Policy`**, and **`Permissions-Policy`** (`client/public/_headers` is not auto-applied by Render Static Sites). Add them in Render Dashboard → Static Site → **Headers**.
3. **`RND-03` (Medium):** Backend cold-start woke in `~16s` (`uptime: 7.14s`); Voice engine timed out at `25s` (free-tier sleep).
4. **`RND-04` (Medium):** Cross-site cookies between `swadhyaayi-1-521o.onrender.com` and `swadhyayi-backend.onrender.com` require `COOKIE_SAMESITE=none` + live browser verification.
5. **`RND-05` (Medium):** Confirm Backend Runtime is **Node** before removing `server/Dockerfile`.
6. **`RND-06` (Low):** Verify `TRUST_PROXY_HOPS=1` from real client IPs post-deploy.

---

## 5. Load & Performance Results (Local PC, Docker-Free, `mongodb-memory-server`)

> Local PC benchmark (`8 CPUs`, `7.75 GB RAM`) — **does not prove 2,000 RPS on Render**. Do **not** load test live Render.

- **`/api/v1/auth/institutions` (30s cache, 4 workers):** **3/3 × 60s @ `2,000 RPS` PASSED** (`1,999.9–2,000.0 RPS`, `0` failed, `0` dropped, P95 **`1.64–2.05 ms`**).
- **`/api/v1/health` (4 workers):** `C1` passed (`2,000.0 RPS`, `0` drop, P95 `1.12 ms`); `C2`/`C3` showed Windows OS/GC jitter (`0` errors, `5,155`/`23` dropped).
- **`/api/v1/coding?limit=20` (auth, uncached DB read):** clean ceiling **`249.9 RPS`** (`0%` error, P95 **`53.12 ms`**); saturates at `@500` (`246.6 RPS`, `8.8%` error).
- **Rate Limiter Proof (`LOAD_TEST=false`):** `401`×10 → **`429`×2**; different email on same IP → `401`.
- **Bundle Size:** Login initial JS ~`373 kB` raw / `~118 kB` gzip; CSS `102.55 kB` / `32.39 kB` gz.
- **Lighthouse CLI:** `NOT TESTED` (not installed in PATH).

---

## 6. Action Plan Before Calling Live Production Ready

1. **Merge, push & deploy `fix/no-docker`** to Render Backend & Frontend (resolves `RND-01`).
2. **Add Security Headers in Render Static Site → Headers** (`CSP`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` — resolves `RND-02`).
3. **Set Render Backend env vars:** `COOKIE_SAMESITE=none`, `TRUST_PROXY_HOPS=1`, `CLIENT_URL=https://swadhyaayi-1-521o.onrender.com`, `API_RATE_LIMIT_MAX=1000`, `CODE_EXECUTION_PROVIDER=disabled` (or Judge0 keys), Razorpay keys, and rotate any old JWT secrets from Git history.
4. **Run read-only Atlas audit script** `server/dist/scripts/audit_pending_marks.js` to check old `PENDING_REVIEW` free marks.
5. **Confirm live:** Backend runtime = Node (then delete `server/Dockerfile`), reload persistence on Chrome/Safari/Firefox, and distinct client IPs (`TRUST_PROXY_HOPS`).
6. **Upgrade local Windows Node** from `v20.18.1` to `>=20.19.0` (`BUG-AUD-13`).

---

## 7. Test Evidence Paths
- `testing/reports/live-audit-playwright.json`
- `testing/reports/zap/zap-audit-passive.json`
- `testing/reports/phase6-k6-nodocker.json`
- `testing/reports/evidence/frontend/`, `testing/reports/evidence/responsive/`, `testing/reports/evidence/phase7/`
- **Application source modified during this audit:** **None**
