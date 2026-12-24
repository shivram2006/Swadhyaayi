# Swadhyayi Enterprise QA, Security, Networking & Performance Test Plan

**Audit Date:** 2026-12-24  
**Branch / Commit:** `fix/audit-all` @ `45adce0` (plus uncommitted local changes: rate limiters temporarily disabled in Express & Nginx per owner request for high-RPS load testing; pre-existing local edits in `CreateAssessmentPage.tsx` and `StudentSubscriptionPage.tsx`)  
**Scope:** Authorized local workspace (`c:\Users\shivr\Desktop\Swadhyay`) and `127.0.0.1` loopback services only. Zero tests against MongoDB Atlas or third-party hosts.

## 1. Objectives
1. Verify build integrity, unit/integration test suites (`server` Vitest, `client` Vitest, `avatar-engine` pytest).
2. Execute live **headed Playwright** browser testing on public/unauthenticated pages across 6 viewports (`360px`, `390px`, `768px`, `1024px`, `1366px`, `1920px`), capturing real screenshots and console/network errors.
3. Verify Express API behavior, security headers, CORS, auth enforcement, CSRF handling, and **rate-limiter disabled state** on live local loopback server.
4. Execute non-destructive security audit: `npm audit` (server & client), secret pattern scan (redacted), CSP/header verification, OWASP ZAP 2.17.1 passive scan on local preview/API, and static code review of auth/RBAC/input validation/sandbox isolation.
5. Audit networking & infrastructure configs (`nginx/nginx.conf`, `docker-compose.yml`, `client/public/_headers`, `client/vercel.json`, listening ports, DNS, HTTP keep-alive & compression).
6. Run controlled progressive **k6 load test** (`10 → 50 → 100 → 250 → 500 → 1,000 → 2,000 → 3,000 → 4,000 → 5,000 RPS`) against local stateless `/api/v1/health` (single-node and cluster if safe with available RAM).
7. Honestly mark DB/Docker-dependent live tests as `BLOCKED` while Docker Desktop daemon is offline and free RAM is ~1.0 GB.

## 2. Entry Criteria & Constraints
- Application source code is **read-only** during this audit.
- Explicit `MONGO_URI=mongodb://127.0.0.1:27017/swadhyayi` whenever starting server or running DB-aware checks.
- No secrets printed or committed.
- One heavy tool at a time (8 CPUs, 7.75 GB RAM total / ~1.02 GB free at audit start).

## 3. Execution Phases
| Phase | Activity | Execution Mode |
|---|---|---|
| 1 | Project Discovery & Architecture Mapping | Executed |
| 2 | Environment & Tool Verification | Executed |
| 3 | Test Plan & Case Documentation | Executed |
| 4 | Frontend Testing (Build + Headed Playwright + 6 Viewports) | Executed (unauthenticated live UI; authenticated UI blocked without MongoDB) |
| 5 | Backend & API Testing (Vitest + Live Stateless/Auth-Rejection API) | Executed |
| 6 | Database Testing (Static schema/index review; live MongoDB blocked) | Partial / BLOCKED (Docker offline) |
| 7 | Security Testing (`npm audit`, secrets scan, headers, CORS, ZAP passive, static OWASP review) | Executed (active DB scan blocked) |
| 8 | Networking & Infrastructure Audit (`nginx.conf`, Compose, headers, ports, HTTP, DNS) | Executed |
| 9 | Performance Audit (Bundle analysis, Core Web Vitals/Lighthouse if runnable) | Executed |
| 10 | Controlled Load & Scalability Testing (k6 progressive 10→5,000 RPS on `127.0.0.1`) | Executed (stateless `/api/v1/health`; DB reads blocked) |
| 11 | Evidence Collection (`testing/reports/evidence/`) | Executed |
| 12 | Report Generation (`QA_AUDIT_REPORT.md` + supporting docs) | Executed |
| 13 | Final Evidence & Link Verification | Executed |

## 4. Safety & Stop Thresholds
- k6 stops or reports bottleneck immediately if error rate > 5% or host RAM drops critically.
- Never target external domains, Atlas, or production deployments.
