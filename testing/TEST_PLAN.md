# Swadhyayi — Enterprise Audit Test Plan

- **Audit Date:** 2026-12-22
- **Authorized Scope:** Local development/staging stack (`http://localhost:3000`, `http://localhost:5000`, `http://127.0.0.1:8001`)
- **Out of Scope:** Third-party external domains, destructive DB operations, production DoS, real customer data.

## 1. Objectives
1. Validate end-to-end UI, routing, forms, responsiveness (`360px` to `1920px`), and basic accessibility across all 4 roles (`STUDENT`, `FACULTY`, `INSTITUTION_ADMIN`, `SUPER_ADMIN`).
2. Validate backend API contracts, error handling, validation, DB schema/indexes, and existing automated unit tests (`Vitest` / `Pytest`).
3. Conduct non-destructive OWASP Top 10 & API security checks, dependency auditing (`npm audit`), secret scanning, and OWASP ZAP **passive** baseline scan.
4. Perform local networking & infrastructure diagnostics (open ports, response headers, compression, keep-alive, DNS, TLS availability, reverse proxy config).
5. Execute controlled **Grafana k6** progressive load testing (`10 → 500 RPS` against stateless `/api/health`) and integrate earlier measured `10 → 5,000 RPS` baseline without overloading MongoDB Atlas.

## 2. Entry Criteria
- Frontend (`:3000`), Backend (`:5000`), and Voice Engine (`:8001`) responding `200 OK`.
- Isolated tools verified in `testing/` (`Playwright 1.66.1`, `Locust 2.48.0`, `k6 v2.4.0`, `OWASP ZAP 2.17.1`, `Temurin JRE 17.0.21.1`).

## 3. Execution Order (Phases 1–13)
1. Project Discovery & Architecture Mapping
2. Environment & Tool Verification
3. Test Plan Creation *(this document)*
4. Frontend & Responsive Testing (`Playwright` headed mode + evidence screenshots)
5. Backend, API & Existing Unit Test Execution (`Vitest`, `Pytest`, live HTTP probes)
6. Database Schema, Index & Pool Verification
7. Security Testing (`OWASP ZAP` passive, `npm audit`, secret scan, live auth/IDOR/injection/CORS checks)
8. Networking & Infrastructure Diagnostics (`netstat`, `curl`, headers, compression, `nginx.conf`)
9. Performance & Bundle/SEO Diagnostics
10. Controlled Load & Scalability Testing (`Grafana k6` safe arrival-rate stages)
11. Evidence Organization (`testing/reports/evidence/`)
12. Markdown Report Generation (`QA_AUDIT_REPORT.md` + `testing/*.md`)
13. Final Report & Screenshot Link Verification

## 4. Safety & Stop Conditions
- Abort k6 immediately if `http_req_failed > 5%` or `p(99) > 1500ms`.
- Never execute OWASP ZAP active scan or heavy DB write loads without explicit written approval.
- Zero application source code modifications during audit.
