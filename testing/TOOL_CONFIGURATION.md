# Tool Configuration & Environment Inventory

**Captured:** 2026-12-24 (Windows 11 Home Single Language 10.0.26300, 8 logical CPUs, 7.75 GB RAM total / 1.02 GB free at audit start)

| Tool | Status | Version / Path | Notes |
|---|---|---|---|
| Node.js | INSTALLED (Below `engines.node`) | `v20.18.1` (`C:/Users/shivr/.antigravity/bin/node.exe` / PATH) | `package.json` requires `>=20.19.0` (`BUG-AUD-13`) |
| npm | INSTALLED | `10.8.2` | Workspace builds & `npm audit` |
| Python | INSTALLED | `3.11.9` | Host Python |
| pytest (`avatar-engine`) | INSTALLED | `9.2.0` (`avatar-engine/.venv/Scripts/pytest.exe`) | Ready |
| Playwright | INSTALLED | `1.66.1` (`testing/playwright`) | Chromium 1260, Firefox 1589, Edge system binary |
| Google Chrome | INSTALLED | `C:\Program Files\Google\Chrome\Application\chrome.exe` | Available for Lighthouse/browser checks |
| Microsoft Edge | INSTALLED | `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe` | Available for Playwright `msedge` |
| Grafana k6 | INSTALLED | `v2.4.0` (`C:\Program Files\k6\k6.exe`) | Progressive load testing |
| Locust | INSTALLED | `2.48.0` (`testing/locust/.venv/Scripts/locust.exe`) | Available; k6 used as primary CLI load driver |
| OWASP ZAP | INSTALLED | `2.17.1` (`testing/tools/zap/zap-2.17.1.jar`) + JRE 17 (`testing/tools/jre17`) | Passive scan on local endpoints |
| Docker CLI | INSTALLED (Daemon STOPPED) | `29.10.2` (`C:\Program Files\Docker\Docker\resources\bin\docker.exe`) | `com.docker.service` Stopped; pipe missing |
| `curl.exe` | INSTALLED | Windows System32 | HTTP/header/keep-alive checks |
| `openssl` / `nmap` / `semgrep` / `trivy` / `gitleaks` / `nuclei` / `newman` | NOT IN PATH | — | Documented as unavailable; equivalent checks run via PowerShell/Node/`npm audit`/ZAP |
| Lighthouse CLI | NOT IN PATH | — | Check availability via `npx` or Chrome |
