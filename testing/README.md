# Swadhyayi Automated Testing Environment (`testing/`)

Isolated, free/open-source QA, Load Testing, and Security Scanning setup. Zero existing application dependencies (`server/`, `client/`, root `package.json`) were modified.

## Directory Structure

```text
testing/
├── config/env.json              # Authorized local/staging targets allowlist
├── playwright/                  # Isolated Playwright E2E (@playwright/test + Chromium)
│   ├── playwright.config.ts     # Headed mode default, videos, screenshots, HTML report
│   └── tests/smoke-and-auth.spec.ts
├── locust/                      # Isolated Python venv (.venv) + Locust web dashboard
│   └── locustfile.py
├── k6/                          # Grafana k6 progressive 10 -> 5,000 RPS load script
│   └── staged_load.js
├── security/                    # OWASP ZAP Automation Framework plans
│   ├── zap-passive.yaml         # Default safe passive scan
│   └── zap-active-staging.yaml  # Staging-only active scan (manual approval required)
├── reports/                     # HTML & JSON reports (playwright/locust/k6/zap)
├── screenshots/                 # Captured screenshots
└── recordings/                  # Playwright videos & traces
```

> **Safety Rule:** Always keep targets strictly on authorized local/staging instances listed in `testing/config/env.json`. Never run heavy load tests against shared/production databases or active security scans against external domains.

---

## 1. Playwright (Headed E2E Browser Automation)

Ensure `client` (`:3000`) and `server` (`:5000`) are running, then from repo root:

```powershell
# Visible headed browser run (default)
pushd testing\playwright
npm test

# Interactive Playwright UI Mode
npm run test:ui

# Open HTML report
npm run report
popd
```

Optional env overrides: `PW_BASE_URL`, `PW_HEADLESS=true`, `PW_SLOW_MO=250`, `PW_TEST_EMAIL`, `PW_TEST_PASSWORD`.

---

## 2. Locust (Load Testing + Live Web Dashboard)

```powershell
# Launch live web dashboard at http://localhost:8089
testing\locust\.venv\Scripts\locust.exe -f testing/locust/locustfile.py --host http://localhost:5000

# Enable authenticated student journeys (be mindful of auth rate limits)
$env:LOCUST_ENABLE_AUTH="true"
testing\locust\.venv\Scripts\locust.exe -f testing/locust/locustfile.py --host http://localhost:5000 --csv testing/reports/locust/run
```

Open `http://localhost:8089` to configure user count, spawn rate, and monitor live active users, RPS, failures, P50/P95/P99 response times.

---

## 3. Grafana k6 (High-Throughput 10 → 5,000 RPS)

Installed cleanly as a portable isolated binary at `testing\tools\k6\k6-v2.4.0-windows-amd64\k6.exe`:

```powershell
# Safe low-load smoke test (10 -> 100 RPS against stateless /api/health)
.\testing\tools\k6\k6-v2.4.0-windows-amd64\k6.exe run testing\k6\staged_load.js -e MAX_STAGE=100 --summary-export testing\reports\k6\smoke-summary.json

# Full progressive ramp up to 5,000 RPS (staging ONLY, explicit approval required)
.\testing\tools\k6\k6-v2.4.0-windows-amd64\k6.exe run testing\k6\staged_load.js -e MAX_STAGE=5000 -e STAGE_DURATION=15s --summary-export testing\reports\k6\full-summary.json
```

Safety thresholds automatically abort the run if error rate exceeds `5%` or `P99 > 1500ms`.

---

## 4. OWASP ZAP (Authorized Security Scanning)

Installed cleanly as a portable bundle with isolated Temurin JRE 17 (`testing\tools\jre17\`):

```powershell
# Point JAVA_HOME at the isolated JRE 17 for this PowerShell session
$env:JAVA_HOME = "$PWD\testing\tools\jre17\jdk-17.0.21.1+2-jre"
$env:PATH = "$env:JAVA_HOME\bin;$env:PATH"

# Passive baseline scan (default safe — no attack payloads)
pushd testing\tools\zap\ZAP_2.17.1
.\zap.bat -cmd -autorun "$PWD\..\..\..\security\zap-passive.yaml"
popd

# Active scan (STAGING ONLY with isolated test DB — requires explicit approval)
pushd testing\tools\zap\ZAP_2.17.1
.\zap.bat -cmd -autorun "$PWD\..\..\..\security\zap-active-staging.yaml"
popd
```

Generated HTML reports are written to `testing/reports/zap/`.
