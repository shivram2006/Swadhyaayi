# Swadhyayi Bug Register (Updated After `fix/no-docker`)

**Updated:** 2026-12-24  
**Branch:** `fix/no-docker` (local commits only — not pushed)  
**Docker Required:** **NO** (Docker Desktop stopped during Phase 6 & 7 verification)

| Bug ID | Issue | Status | Files Changed | Verification Proof |
|---|---|---|---|---|
| **FREE-MARKS** | `submitAssessment` awarded full points on runner error or missing test cases | **FIXED** | `assessment.model.ts`, `assessment.service.ts`, `assessment.controller.ts`, `assessment.routes.ts`, `AssessmentArenaPage.tsx`, `FacultyResultsPage.tsx`, `audit_pending_marks.ts` | `code_executor.test.ts` (6/6, double regrade idempotent) + E2E Playwright `Assessment submission ends as Result pending` (`9/9`) |
| **BUG-NEW-01** | Rate limiters removed across Express & Nginx | **FIXED** | `config/index.ts`, `rateLimiters.ts`, `app.ts`, `auth.routes.ts`, `coding.routes.ts`, `assessment.routes.ts`, `AssessmentArenaPage.tsx` | `rate_limiters.test.ts` (6/6) + live `LOAD_TEST=false`: 10×`401`, 11th & 12th→`429`, other email on same IP→`401` |
| **BUG-NEW-02** | `axios` moderate SSRF / URL bypass (`GHSA-26pv-57r2-4g6r`) | **FIXED** | `client/package.json`, `package-lock.json` (`axios@1.22.0`) | Root `npm audit`: `0` critical / `0` high / `0` moderate / `0` low |
| **BUG-NEW-03** | Oversized JSON body (`>10 MB`) returned `HTTP 500` | **FIXED** | `server/src/core/middleware/errorHandler.ts` | `phase4_hardening.test.ts`: `11 MB` → `413 PAYLOAD_TOO_LARGE` |
| **BUG-NEW-04** | Student password policy allowed `min(6)` & uncapped length | **FIXED** | `auth.schema.ts`, `student.schema.ts`, `RegisterStudentPage.tsx` | `phase4_hardening.test.ts`: `<8` chars & `>72` UTF-8 bytes rejected |
| **BUG-NEW-05** | `/api/health` omitted DB readiness; buffering hung `10s` | **FIXED** | `app.ts`, `server.ts` | `phase4_hardening.test.ts`: `/api/health` `200`, `/api/ready` `503` when DB down, data route `503 DATABASE_UNAVAILABLE` |
| **BUG-NEW-06** | Missing `<h1>` on `/register-student` & `/register-institution` | **FIXED** | `RegisterStudentPage.tsx`, `RegisterInstitutionPage.tsx` | `client` build pass + single `<h1>` added on both pages (live re-audit pending) |
| **BUG-NEW-07** | Missing explicit `htmlFor`/`id` + inconsistent ALL-CAPS labels | **FIXED** | `LoginPage.tsx`, `RegisterStudentPage.tsx` | Explicit `htmlFor` linked & Title Case applied (live re-audit pending) |
| **BUG-NEW-08** | Vitest mis-collected `node:test` file `codingJudge.test.js` | **FIXED** | Deleted `codingJudge.test.js`; added `coding_judge_harness.test.ts` | `32/32` server Vitest files (`186/186` tests) green |
| **BUG-NEW-09** | `resume.model.ts` had `0` explicit compound `.index()` | **FIXED** | `server/src/modules/resume/resume.model.ts` | `explain('executionStats')` on temp MongoDB: `IXSCAN` on `{"institutionId":1,"userId":1,"updatedAt":-1}` |
| **BUG-AUD-12** | Wildcard `https://*.onrender.com` & `img-src https:` in CSP | **FIXED** | `client/public/_headers`, `client/vercel.json`, `client/vite.config.ts` | Replaced with exact origins `https://swadhyayi-backend.onrender.com` & `https://swadhyayi-voice.onrender.com`; `img-src 'self' data: blob:` |
| **BUG-AUD-13** | Host PC Node `v20.18.1` < `engines.node >=20.19.0` | **NEEDS OWNER** | `package.json` & `.nvmrc` unchanged | Upgrade Node on Windows host PC to `20.19.x`+ |
| **BUG-INF-01** | Docker Compose / `sandboxRunner` / `sandboxWorker` coupling | **FIXED** | Removed Docker files, replaced with `codeExecutor.ts` (`disabled` / `judge0`) | `devops_specs.test.ts` (4/4): 0 `sandboxRunner`/`child_process` imports in `server/src` (`server/Dockerfile` kept per STOP rule) |

## Verification Totals (Docker Offline)
- **Server build (`tsc`):** PASS
- **Client build (`tsc && vite build`):** PASS (`17.61s`)
- **Server Vitest:** `32/32` files (`186/186` tests) PASS
- **Client Vitest:** `1/1` file (`2/2` tests) PASS
- **Python `avatar-engine` pytest:** `3/3` PASS (`0.04s`)
- **`npm audit` (monorepo root):** `0` critical, `0` high, `0` moderate, `0` low
- **Playwright E2E (`phase7-e2e-nodocker.mjs`):** `9/9` PASS (Resume IXSCAN, student login, reload persistence, coding disabled notice & buttons, assessment `"Result pending"`, faculty results, admin dashboard)
- **k6 `LOAD_TEST=false`:** `401`×10 → `429`×2, other email on same IP → `401`
