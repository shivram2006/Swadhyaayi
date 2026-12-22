# Swadhyayi Testing & Audit Suite

All isolated testing tools and reports live inside `testing/` without polluting application dependencies.

## Directory Layout
- `testing/playwright/` — Playwright `1.66.1` (`chromium`, `firefox`, `msedge`) E2E specs & config.
- `testing/locust/` — Locust `2.48.0` isolated venv.
- `testing/k6/` — Grafana k6 scripts (`phase5g-verify.js`, `staged-rps.js`, `run_phase5g_server.js`).
- `testing/security/` — OWASP ZAP `2.17.1` passive (`zap-passive.yaml`, `zap-passive-prod.yaml`) and staging active (`zap-active-staging.yaml`) plans.
- `testing/reports/` — JSON/HTML scan outputs, Lighthouse JSON, k6 summaries, and `evidence/` screenshots.
- `testing/TEST_PLAN.md`, `TEST_CASES.md`, `BUG_REGISTER.md`, `SECURITY_REPORT.md`, `PERFORMANCE_REPORT.md`, `NETWORK_REPORT.md`, `TOOL_CONFIGURATION.md`, `PROGRESS.md`, `BLOCKED.md`.

## Quick Commands (Windows PowerShell)
```powershell
# 1. Server unit/integration tests & avatar-engine pytest
pushd server; npx.cmd vitest run --exclude tests/codingJudge.test.js; popd
avatar-engine\.venv\Scripts\pytest.exe avatar-engine\tests -v

# 2. Playwright visible headed audit (against vite preview on :4173)
$env:PW_HEADLESS='false'; $env:PW_BASE_URL='http://127.0.0.1:4173'
pushd testing/playwright; npx.cmd playwright test tests/full-audit-headed.spec.ts --project=chromium; popd

# 3. Cross-browser smoke (Chromium, Firefox, Edge)
$env:PW_HEADLESS='true'; $env:PW_BASE_URL='http://127.0.0.1:4173'
pushd testing/playwright; npx.cmd playwright test tests/prod-build-unauth.spec.ts --project=chromium --project=firefox --project=msedge --workers=1; popd

# 4. OWASP ZAP passive scan (using portable JRE 17)
$env:JAVA_HOME="C:\Users\shivr\Desktop\Swadhyay\testing\tools\jre17\jdk-17.0.21.1+2-jre"
$env:PATH="$env:JAVA_HOME\bin;$env:PATH"
pushd testing/tools/zap/ZAP_2.17.1; .\zap.bat -cmd -autorun C:\Users\shivr\Desktop\Swadhyay\testing\security\zap-passive-prod.yaml; popd

# 5. Staged k6 load test (isolated local stateless Express only — never target Atlas)
$k6 = "C:\Users\shivr\Desktop\Swadhyay\testing\tools\k6\k6-v2.4.0-windows-amd64\k6.exe"
& $k6 run -e TARGET_RPS=100 -e DURATION=6s -e TARGET_URL=http://127.0.0.1:5058/api/v1/health testing/k6/staged-rps.js
```
