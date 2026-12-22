# Tool Configuration & Installed Versions

| Tool | Version | Location / Mode | Purpose |
|---|---|---|---|
| **Playwright** | `1.66.1` (Chromium `161.0.8219.4` + FFmpeg) | `testing/playwright/` | Headed E2E browser testing, multi-viewport screenshots, videos, console/network capture |
| **Locust** | `2.48.0` (Python `3.11.9`) | `testing/locust/.venv/` | Realistic user journey load testing with live web dashboard (`:8089`) |
| **Grafana k6** | `v2.4.0` (`go1.26.11`, `windows/amd64`) | `testing/tools/k6/k6-v2.4.0-windows-amd64/k6.exe` | High-throughput arrival-rate HTTP load testing with P95/P99 thresholds |
| **OWASP ZAP** | `2.17.1` | `testing/tools/zap/ZAP_2.17.1/zap.bat` | Authorized passive security scanning (active staging plan disabled by default) |
| **Temurin JRE** | `17.0.21.1+2` | `testing/tools/jre17/jdk-17.0.21.1+2-jre/` | Isolated Java runtime for OWASP ZAP |
| **Node.js / npm** | `v20.18.1` | System | Runtime, `npm audit`, Vitest, API diagnostics |
| **Python** | `3.11.9` | System | `avatar-engine`, Pytest |
| **curl.exe / netstat** | Windows built-in | System | HTTP header/compression/port diagnostics |

## Tools Not Installed (Explicitly Disclosed)
- `lighthouse`, `axe-core` CLI, `semgrep`, `trivy`, `gitleaks`, `nmap`, `openssl`, `newman`, `wireshark`, `docker`, `jmeter`, `grafana`, `prometheus`.
- Note: Core accessibility checks (labels, `id`/`name`, `alt`, keyboard focus, ARIA) and secret-pattern scanning were executed programmatically via Playwright & Node/PowerShell scripts instead.
