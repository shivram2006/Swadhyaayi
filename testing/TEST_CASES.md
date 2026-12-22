# Swadhyayi — Test Case Execution Matrix

| ID | Category | Test Case | Status | Evidence / Notes |
|---|---|---|---|---|
| TC-01a | Auth | Invalid login rejected gracefully | **PASSED** | `testing/reports/evidence/security/login-wrong-password.png` |
| TC-01b | Auth | Forgot password displays admin notice | **PASSED** | `playwright-activity.log` |
| TC-01c | Auth | Register institution route accessible | **PASSED** | `testing/reports/evidence/frontend/register-institution.png` |
| TC-02a | Responsive | Student Dashboard `360px` mobile | **PASSED** | `testing/reports/evidence/responsive/student-mobile-360.png` (`scrollW=354`) |
| TC-02b | Responsive | Student Dashboard `390px` mobile | **PASSED** | `testing/reports/evidence/responsive/student-mobile-390.png` (`scrollW=385`) |
| TC-02c | Responsive | Student Dashboard `768px` tablet | **PASSED** | `testing/reports/evidence/responsive/student-tablet-768.png` (`scrollW=762`) |
| TC-02d | Responsive | Student Dashboard `1024px` laptop | **PASSED** | `testing/reports/evidence/responsive/student-laptop-1024.png` |
| TC-02e | Responsive | Student Dashboard `1366px` desktop | **PASSED** | `testing/reports/evidence/responsive/student-desktop-1366.png` |
| TC-02f | Responsive | Student Dashboard `1920px` desktop | **PASSED** | `testing/reports/evidence/responsive/student-desktop-1920.png` |
| TC-02g | Frontend | Coding workspace & Mock Interview setup | **PASSED** | `coding-workspace.png`, `mock-interview-setup.png` |
| TC-03 | Frontend | Faculty, Admin & Super Admin smoke | **PASSED** | `0` console errors, `0` failed requests |
| TC-04 | Backend | Vitest unit & integration suite (`157` tests) | **FAILED** | `150` passed / `7` failed (`4` files failed) |
| TC-05 | Backend | `avatar-engine` Pytest suite | **BLOCKED** | `pytest` not installed in global Python 3.11 |
| TC-06 | Security | SQLi / NoSQLi / JWT `alg=none` / tampering / IDOR / traversal / `evil.sh` | **PASSED** | All blocked cleanly in live API checks |
| TC-07 | Security | OWASP ZAP passive scan (`:3000`, `:5000/api/v1`) | **PASSED (Alerts)** | `0` High, `3` Medium, `1` Low (`zap-passive-report.html`) |
| TC-08 | Security | OWASP ZAP active scan | **NOT TESTED** | Awaiting explicit approval for isolated staging DB |
| TC-09 | Load | Grafana k6 controlled (`10 → 500 RPS`) | **FAILED Threshold** | `0.00%` error rate, `P95=955.52ms` (`>500ms` limit) |
| TC-10 | Load | Baseline staged load (`10 → 5,000 RPS`, stateless `/api/health`) | **LIMITED** | Rate-limited at `1,000 req`; CPU saturated at `4k–5k RPS` |
