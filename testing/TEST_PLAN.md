# Swadhyayi — Enterprise Audit Test Plan

- **Audit Date:** 2026-12-22
- **Target Branch / Commit:** `fix/audit-hardening` @ `2866449`
- **Source Code Mutation Policy:** **STRICT READ-ONLY** — zero edits to `client/src/`, `server/src/`, `avatar-engine/app/`, or Docker/CI configs during this audit.
- **Database Safety Policy:** Never run destructive tests, active scans, or load tests against MongoDB Atlas. Local MongoDB/Redis containers are unavailable because Docker Desktop is not installed on this Windows 11 host.

## Scope & Architecture Coverage
- **Frontend:** React `18.3.1` + Vite `6.4.6` + Tailwind CSS `3.4.17` (`33` page files, `42` routes in `client/src/App.tsx`).
- **Backend:** Express `4.21.2` + TypeScript `5.7.3` + Zod `4.6.7` (`12` route modules, `99` endpoints across `auth`, `tenants`, `students`, `coding`, `aptitude`, `roadmaps`, `leaderboards`, `assessments`, `resumes`, `opportunities`/`applications`, `subscriptions`, `interview`).
- **Database:** MongoDB Atlas (`mongoose@9.13.6`, `mongodb@7.9.1`, `11` model files).
- **Voice/Avatar Engine:** FastAPI + Python `3.11.9` (`127.0.0.1:8001`).

## Phases & Safety Gates
1. **Phase 1–2 (Discovery & Tools):** Architecture mapping, port audit, tool inventory, static config review.
2. **Phase 3 (Test Plan):** Formalize plan, cases, and tool configuration before execution.
3. **Phase 4 (Frontend — Visible Headed Playwright):** Launch Chromium in **headed mode** against isolated `vite preview` (`http://127.0.0.1:4173`), verify `/login`, `/register`, `/register-institution`, form validation, keyboard navigation, responsive viewports (`360`, `390`, `768`, `1024`, `1366`, `1920`), accessibility basics, CSP, zero `localStorage` tokens, and capture PNG evidence in `testing/reports/evidence/`.
4. **Phase 5–6 (Backend, API & Database):** Static + isolated runtime tests (`vitest`, `node --test`, `pytest`), safe non-destructive API header/error/auth probes against isolated local Express process (zero Atlas calls), schema/index inspection across all `11` Mongoose models.
5. **Phase 7 (Security):** `npm audit`, secret/hardcoded-credential scan (`git grep`), OWASP ZAP `2.17.1` passive scan on prod preview, safe SQLi/NoSQLi/XSS/JWT/CSRF/traversal unit verification, auth/header/cookie review. Active ZAP scan against DB-backed API blocked (no local MongoDB).
6. **Phase 8 (Networking & Infrastructure):** `netstat`, `curl -I` header checks, `nslookup` local/configured DNS checks, TLS/proxy/Nginx/Dockerfile/Compose/CI audit. (No external port scanning or flooding.)
7. **Phase 9 (Performance):** Lighthouse audit on `/login` (`127.0.0.1:4173`), bundle chunk analysis, Core Web Vitals (LCP, FCP, CLS, TBT, SI).
8. **Phase 10 (Controlled Load & Scalability):** Grafana `k6 v2.4.0` progressive ramp (`10 → 50 → 100 → 250 → 500 → 1,000 → 2,000 → 3,000 → 4,000 → 5,000 RPS`) with safety stop thresholds against **isolated stateless local Express process** (`LOAD_TEST=true`, zero Atlas traffic), plus separate `LOAD_TEST=false` burst proving `429` enforcement.
9. **Phase 11–13 (Evidence & Reports):** Verify all evidence paths exist and generate `QA_AUDIT_REPORT.md` + all 8 supporting docs in `testing/`.
