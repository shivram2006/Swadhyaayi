# Swadhyayi — Testing Tool Configuration

| Tool | Version / Status | Path / Invocation | Purpose |
|---|---|---|---|
| Node.js / npm | `v20.18.1` / `10.8.2` | System PATH *(warn: `mongoose@9.13.6` wants `>=20.19.0`)* | Server/client builds, Vitest, `node --test`, `npm audit` |
| Python | `3.11.9` | System PATH + `avatar-engine\.venv\` | `pytest 9.2.0` for `avatar-engine` |
| Playwright | `1.66.1` (`chromium-1260`, `firefox-1589`, system `msedge`) | `testing/playwright/` | Visible headed & cross-browser E2E + screenshots |
| Grafana k6 | `v2.4.0` (`windows/amd64`) | `testing/tools/k6/k6-v2.4.0-windows-amd64/k6.exe` | Progressive HTTP load testing (`10 → 5,000 RPS`) |
| Locust | `2.48.0` | `testing/locust/.venv/Scripts/locust.exe` | Web-dashboard load testing *(installed, ready)* |
| OWASP ZAP | `2.17.1` | `testing/tools/zap/ZAP_2.17.1/zap.bat` | Passive & staging active security scans |
| Temurin JRE | `17.0.21.1+2` | `testing/tools/jre17/jdk-17.0.21.1+2-jre/` | Runtime for OWASP ZAP |
| Lighthouse | `npx lighthouse` | On-demand via npm | Core Web Vitals & category scores |
| Windows Net Tools | `curl.exe`, `nslookup`, `tracert`, `netstat` | System32 | HTTP headers, DNS, port binding checks |
| Docker / WSL2 | **MISSING** | Requires admin UAC + reboot | Local MongoDB, Redis, hardened sandbox |
| `mongod` / `redis-server` | **MISSING** | Provided via Docker once installed | Local DB/cache testing |
| `nmap`, `tshark`, `semgrep`, `trivy`, `gitleaks`, `nuclei`, `openssl`, `newman` | **MISSING** | Optional (not installed) | Substituted with `git grep`, `npm audit`, ZAP, `netstat` |
