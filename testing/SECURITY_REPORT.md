# Swadhyayi Security Assessment Report

**Audit Date:** 2026-12-24  
**Scope:** Authorized local workspace and loopback `127.0.0.1` endpoints only. Non-destructive tests only.  
**Active DB/Exploit Scans:** **BLOCKED** (Docker Desktop daemon offline — no local MongoDB/Redis container).

## 1. Security Findings Summary

| ID | Vulnerability / Risk | CVSS / Basis | Severity | Component | Evidence | Retest Status |
|---|---|---|---|---|---|---|
| **SEC-F-01** | Rate limiting disabled across Express & Nginx | OWASP API4:2023 | **High** | `app.ts`, `auth.routes.ts`, `coding.routes.ts`, `nginx.conf` | `35/35` rapid `POST /api/v1/auth/login` → `400`, **`0 × 429`** | OPEN (intentional for load test) |
| **SEC-F-02** | `axios` `allowAbsoluteUrls` SSRF/URL bypass | **5.9** (`CWE-918`) | **Medium** | `client` (`axios` `1.0.0 - 1.21.1`) | `GHSA-26pv-57r2-4g6r`, `fixAvailable: true` | OPEN |
| **SEC-F-03** | Client CSP uses wildcard `https://*.onrender.com` & `img-src https:` | OWASP A05:2021 | **Medium** | `_headers`, `vercel.json`, `vite.config.ts` | ZAP 2.17.1 alert `CSP: Wildcard Directive` (count=3) | NEEDS OWNER (prod API origin) |
| **SEC-F-04** | Client CSP allows `style-src 'unsafe-inline'` | OWASP A05:2021 | **Medium** | `_headers`, `vercel.json`, `vite.config.ts`, `nginx.conf` | ZAP 2.17.1 alert `CSP: style-src unsafe-inline` (count=5) | Accepted Risk (React inline styles) |
| **SEC-F-05** | Weak student registration password policy (`min(6)`) | OWASP A07:2021 | **Medium** | `server/src/modules/auth/auth.schema.ts:39` | `z.string().min(6)` vs `min(8)` for institution admin | OPEN |
| **SEC-F-06** | Oversized JSON body triggers unhandled `500` instead of `413` | OWASP A05:2021 | **Medium** | `server/src/core/middleware/errorHandler.ts` | `11 MB` payload → `500` + stack trace log | OPEN |
| **SEC-F-07** | Old JWT secrets from prior git history | OWASP A02:2021 | **Low / Action** | Git history (fixed in `docker-compose.yml` head) | Current compose enforces `${JWT_*_SECRET:?}` | Rotate if ever deployed |

## 2. Verified Security Controls (PASSED)
- **Authentication Enforcement:** All 9 tested protected endpoints (`/auth/me`, `/coding`, `/students`, `/subscriptions/admin/telemetry`, `/interview/results`, `/assessments`, `/resumes`, `/opportunities`, `/tenants/overview`) returned `401` without auth.
- **JWT Forgery (`alg:none`):** Rejected with `401 UNAUTHORIZED`.
- **NoSQL Injection (`{ "$ne": null }` in login):** Rejected with `400` by Zod validation.
- **Path Traversal (`..%2F..%2Fpackage.json` & `..%5C..%5Cpackage.json`):** Rejected with `400`, zero file leakage.
- **XSS Handling (Frontend Input):** `<script>window.__xss_test=1</script>` in `/login` did not execute (`false`). Static scan found `0` uses of `dangerouslySetInnerHTML`, `innerHTML`, `eval(`, `new Function`, or `child_process.exec(`.
- **Sandbox Fail-Closed:** `sandbox_isolation.test.ts` (3/3) and `sandbox_runner.test.ts` confirmed `503 SANDBOX_UNAVAILABLE` when Docker is offline — zero host execution fallback.
- **CORS:** Strictly allows `http://localhost:3000` with `credentials: true`; returns no `Access-Control-Allow-Origin` for `https://evil.example.com`.
- **Demo Credentials Leak Check:** `0` demo credentials or quick-login strings present in `client/dist/` (gated by `import.meta.env.DEV`).
- **Secret Scan:** `0` hardcoded credentials/keys in tracked code. Only match was `.gitignore`d local TLS key `nginx/certs/key.pem` (`.gitignore:17`).
- **Express Security Headers (Helmet):** `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `X-Powered-By` stripped, `COOP: same-origin`, `CORP: same-origin`, `HSTS: max-age=31536000; includeSubDomains`.
- **CSRF Cookie:** `GET /api/v1/auth/csrf-token` sets `csrfToken` with `SameSite=Lax; Path=/`.
- **OWASP ZAP 2.17.1 Passive Scan:**
  - `http://127.0.0.1:5000` (`/api/v1/health`): **0 alerts**
  - `http://127.0.0.1:4173` (production Vite preview): **2 Medium** (`CSP: Wildcard Directive`, `CSP: style-src unsafe-inline`), **1 Info** (`Modern Web Application`). Raw JSON: `testing/reports/zap/zap-audit-passive.json`.
- **Server `npm audit`:** `0` vulnerabilities (0 critical, 0 high, 0 moderate, 0 low).

## 3. Blocked / Unverified Security Checks
- Live IDOR / cross-tenant privilege-escalation tests against seeded MongoDB (Docker offline).
- Live SQLi/NoSQLi authenticated parameter fuzzing & OWASP ZAP **active** scan (Docker offline).
- Live Docker container breakout / fork-bomb / memory-bomb sandbox checks (Docker offline).
- Production TLS certificate validity on live public domain (no production URL in scope).
