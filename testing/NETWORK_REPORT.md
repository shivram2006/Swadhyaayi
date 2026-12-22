# Swadhyayi — Networking & Infrastructure Audit Report

- **Date:** 2026-12-22 (`fix/audit-hardening` @ `2866449`)
- **Scope:** Localhost interfaces, HTTP response headers, CORS, compression, DNS (`localhost`), Dockerfiles, `docker-compose.yml`, `nginx/nginx.conf`, and `.github/workflows/ci.yml`. *(No external port scans or production URLs probed.)*

## 1. Listening Ports & Interface Bindings (`netstat -ano`)
| Port | Binding | Process | Assessment |
|---|---|---|---|
| `3000` | `127.0.0.1:3000` | Vite dev server | **PASSED** (loopback only) |
| `8001` | `127.0.0.1:8001` | Python `avatar-engine` | **PASSED** (loopback only) |
| `5000` | `0.0.0.0:5000` | Express API dev server | **POTENTIAL ISSUE (`BUG-AUD-08`)** — exposed to LAN; bind to `127.0.0.1` in local dev |
| `6379` / `27017` | Not listening locally | — | Docker Desktop missing |

Active outbound TCP connections from PID `11668` (`:5000`) to MongoDB Atlas (`:27017`) were observed; therefore zero load/active scans targeted `:5000`.

## 2. HTTP Response Headers & Networking (`curl.exe`)
- **Frontend Production Preview (`http://127.0.0.1:4173/login`):**
  - `HTTP/1.1 200 OK`, `Connection: keep-alive`, `Keep-Alive: timeout=5`
  - `X-Content-Type-Options: nosniff` ✅
  - `X-Frame-Options: SAMEORIGIN` ✅
  - `Referrer-Policy: strict-origin-when-cross-origin` ✅
  - `Permissions-Policy: camera=(), geolocation=(), microphone=(self)` ✅
  - `Content-Security-Policy`: strict (`default-src 'self'`, **no Google Fonts**) ✅ *(replace `https://*.onrender.com` with exact prod API origin)*
- **Express API (`http://127.0.0.1:5057/api/v1/health`):**
  - Helmet headers live: `CSP`, `COOP: same-origin`, `CORP: same-origin`, `HSTS: max-age=31536000; includeSubDomains`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `X-XSS-Protection: 0` ✅
  - `RateLimit-Policy: 300;w=900`, `RateLimit-Limit: 300`, `RateLimit-Remaining: 298` ✅
  - `Vary: Origin, Accept-Encoding` (compression middleware enabled) ✅
  - Evil CORS origin (`https://evil-attacker.example`): `Access-Control-Allow-Origin` **omitted** ✅
  - `http://127.0.0.1:4173` CORS origin: **blocked** (`BUG-AUD-11`) — causes `/register-student` fetch failure on `vite preview`.

## 3. DNS & TLS
- `nslookup localhost` → **`127.0.0.1`** (**PASSED**).
- Production TLS certificate validity, expiration, HTTP→HTTPS redirect, HTTP/2/HTTP/3, MX/SPF/DKIM/DMARC: **NOT TESTED** (no production domain authorized in this session).

## 4. Infrastructure Config Findings
- **`docker-compose.yml`:**
  - `BUG-AUD-01` (**Critical**): hardcoded JWT secrets (`lines 53-54`).
  - `BUG-AUD-02` (**High**): `27017` and `6379` exposed on `0.0.0.0` with no authentication.
  - `BUG-AUD-03` (**High**): sets `REDIS_HOST`/`REDIS_PORT` instead of `REDIS_URL`.
- **`nginx/nginx.conf`:**
  - `BUG-AUD-05` (**High**): no `443 ssl` TLS block, no CSP, deprecated `X-XSS-Protection: 1; mode=block`.
  - Positive: `gzip on`, `keepalive 32` upstream, `limit_req_zone` (`50r/s`, burst `100`).
- **`client/Dockerfile`:**
  - `BUG-AUD-04` (**High**): zero security headers in containerized Nginx static config.
- **`server/Dockerfile`:**
  - `BUG-AUD-06` (**High**): no Docker CLI for `SandboxRunner`; retains unnecessary `python3`/`gcc`/`g++`.
- **`.github/workflows/ci.yml`:**
  - `BUG-AUD-03` (`REDIS_HOST` vs `REDIS_URL`) & `BUG-AUD-15` (runs `sandbox_runner.test.ts` without sandbox Docker image).
