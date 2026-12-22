# Audit Hardening Progress (`fix/audit-hardening`)

| Phase | Task | Status | Proof / Commit |
|---|---|---|---|
| 0 | Setup branch, tools, docker-compose.dev.yml & baseline | DONE (Docker blocked) | Commit `2a6d160`; Docker/WSL2 logged in `BLOCKED.md` |
| 1.1 | Docker Sandbox isolation (`SandboxRunner`) | DONE (Live attacks blocked by Docker) | `tsc` pass; `sandbox_isolation.test.ts` 3/3 pass; live Docker attack suite blocked until Docker Desktop installed |
| 1.2 | Vulnerable packages (`mongoose`, `mongodb`, `zod`, `vitest`, `tinypool`) | DONE | `vitest@4.1.12`, `zod@4.6.7`, `mongoose@9.13.6` (`mongodb@7.9.1`). `npm audit`: Server `0/0/0/0`, Client `0/0/0/0`. `tsc` pass. Note: `EBADENGINE` warns Node `>=20.19.0` (host `v20.18.1`). |
| 1.3 | Failing server tests (`assessment_ecosystem`, `sandbox_runner`, `codingJudge`) | DONE (Docker exec tests blocked) | `assessment_ecosystem` 10/10 pass (fixed stale cohort mocks, kept prod cohort scoping); `subscription_ecosystem` 8/8 pass; 26/26 non-Docker Vitest files (153/153 tests) pass. `sandbox_runner.test.ts` & 1/8 of `codingJudge.test.js` need live Docker (logged in `BLOCKED.md`). |
| 2.4 | Real Razorpay order & raw-body HMAC webhook flow | DONE (live keys pending user env) | Server-calculated pricing, `PaymentOrder` + `WebhookEvent` idempotency, raw-body `timingSafeEqual` HMAC, prod `402` lockout. `payment_razorpay.test.ts` 7/7 + `subscription_ecosystem.test.ts` 8/8. Env names in `.env.example`. |
| 2.5 | Strict CSP on `client/public/_headers` & `client/vercel.json` | DONE | Added strict CSP (plus dev/preview headers in `vite.config.ts`); retained `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`. Google Fonts origins removed in Task 4.14. |
| 2.6 | Redis-backed rate limiting (user/IP key, `trust proxy`, `LOAD_TEST` bypass) | DONE | `rate-limit-redis@4.2.1` + `ioredis`; separate `api` (300/15m), `auth` (10/15m), `codeexec` (20/m); `RATE_LIMIT_FAIL_CLOSED` documented; `LOAD_TEST=true` strictly ignored in `production`. `rate_limiters.test.ts` 3/3 pass. |
| 2.7 | Orphaned subscription `6b0537be3583bf14f57698d7` backup & delete (Atlas) | DONE | Confirmed `institutionId: 6b0537be3583bf14f57698d7` has no `Institution` doc (`subId: 6b06be43228945adab7a8c40`). Exported to git-ignored `backups/orphan_sub_6b0537be3583bf14f57698d7.backup.json` and deleted `1` record. |
| 2.8 | Demo login absent from prod `dist/` | DONE | Rebuilt `client/dist/`; grep for `Password@123`, `student1@nit.ac.in`, `Demo quick-login` returned `0` matches (`DIST_CLEAN_NO_DEMO_CREDS`). |
| 3.9 | HttpOnly/Secure/SameSite refresh cookie + rotation + CSRF + in-memory access token | DONE | Removed all `localStorage` tokens from `AuthContext.tsx`; refresh token HttpOnly cookie-only (`path: /api/v1/auth`, `sameSite: lax`, `secure` in prod) + double-submit `X-CSRF-Token` verified timing-safely. `auth_cookie_csrf.test.ts` 4/4 + `api_auth_rbac.test.ts` 9/9 pass. |
| 3.10 | `React.lazy()` + `Suspense` route splitting (before/after login JS size) | DONE | Login initial JS: **`813.53 kB → 372.17 kB`** (`-54.3%` raw; gzip `209.15 kB → 117.99 kB`, `-43.6%`; `index` chunk `531.36 kB → 90.00 kB`, `-83.1%`). |
| 3.11 | Persist AI Mock Interview results in MongoDB (scoped + ownership test) | DONE | Added `MockInterviewResult` model, `GET/DELETE /results`, saved on `/evaluate`. `interview_results.test.ts` 3/3 pass (verifies user+tenant ownership). |
| 3.12 | Bind Vite dev server to `127.0.0.1` | DONE | Changed `server.host` in `client/vite.config.ts` to `'127.0.0.1'`. |
| 3.13 | `avatar-engine` venv + `pytest` passing | PENDING | — |
| 4.14 | Self-host Google Fonts & remove from CSP | DONE | Bundled `@fontsource/ibm-plex-sans` + `@fontsource/jetbrains-mono` (400/500/600); removed Google Fonts links & CSP origins (`fonts.googleapis.com`, `fonts.gstatic.com`). Fixes `BUG-ENT-06` (SRI). |
| 4.15 | Fix remaining form `id`/`name` warnings | PENDING | — |
| 4.16 | Remaining open items in `testing/BUG_REGISTER.md` | PENDING | — |
| 5 | Sequential final verification + rewritten `QA_AUDIT_REPORT.md` | PENDING | — |
