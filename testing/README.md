# Swadhyayi Testing & Audit Suite

Central index for the 2026-12-24 enterprise QA, security, networking, and performance audit.

## Reports
- [QA_AUDIT_REPORT.md](../QA_AUDIT_REPORT.md) — Main executive audit report (root)
- [TEST_PLAN.md](TEST_PLAN.md) — Scope, constraints, phases & stop thresholds
- [TEST_CASES.md](TEST_CASES.md) — Full test execution ledger (PASSED / FAILED / BLOCKED / NOT TESTED)
- [BUG_REGISTER.md](BUG_REGISTER.md) — Detailed bug register & reproduction steps
- [SECURITY_REPORT.md](SECURITY_REPORT.md) — Security findings, `npm audit`, secret scan & ZAP 2.17.1 passive results
- [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md) — Progressive k6 (`10 → 5,000 RPS`) & bundle size metrics
- [NETWORK_REPORT.md](NETWORK_REPORT.md) — Ports, DNS, keep-alive, headers, Nginx & Docker Compose audit
- [TOOL_CONFIGURATION.md](TOOL_CONFIGURATION.md) — Installed tool versions & host specs

## Running Individual Audit Scripts (Local Only)
```powershell
# 1. Headed Playwright live audit (builds client/dist first)
Set-Location testing/playwright; node run-live-audit.mjs

# 2. Live API security & header probe
node testing/security/live-api-probe.js

# 3. Progressive k6 load test (single stage example)
k6 run -e BASE_URL=http://127.0.0.1:5059 -e STAGE_TARGET=1000 -e STAGE_DURATION=6s testing/k6/audit-stage.js
```

> Always pass `MONGO_URI=mongodb://127.0.0.1:27017/swadhyayi` explicitly when starting services with a database. Never run load tests or active scans against MongoDB Atlas or production.
