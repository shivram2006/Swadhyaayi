# Swadhyayi — Networking & Infrastructure Report

## 1. Local Listening Ports (`netstat -ano -p TCP`)
- `0.0.0.0:5000` (Express API — PID `27844`): listens on all interfaces (acceptable in container behind reverse proxy; restrict via firewall/proxy in prod).
- `127.0.0.1:8001` (Python Voice Engine — PID `13336`): properly restricted to loopback only.
- `0.0.0.0:3000` (Vite Dev Server — PID `12164`): responds `200 OK` on **both** `http://localhost:3000` and `http://127.0.0.1:3000` with `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`.

## 2. DNS Check (`Resolve-DnsName localhost`)
- `localhost` → `::1` (IPv6) and `127.0.0.1` (IPv4).

## 3. HTTP Response Headers (`http://127.0.0.1:5000/api/health`)
- **Security Headers (Helmet):** `CSP`, `HSTS (max-age=31536000; includeSubDomains)`, `COOP: same-origin`, `CORP: same-origin`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: no-referrer`, `X-Powered-By` stripped.
- **Connection:** `keep-alive`, `Keep-Alive: timeout=5`, `Vary: Origin, Accept-Encoding`.
- **Rate Limit Headers:** `RateLimit-Policy: 1000;w=900`, `RateLimit-Limit: 1000`.
- **Reverse Proxy Compatibility:** `app.set('trust proxy', 1)` configured in `server/src/app.ts`.

## 4. Infrastructure Gaps & Unverified Items
- **TLS / SSL / External DNS / Remote Port Scan:** **NOT TESTED** (`openssl` & `nmap` not installed; local dev stack runs plain HTTP).
- **Missing IaC:** No root `Dockerfile`, `docker-compose.yml`, or `render.yaml` in repo.
- **Nginx Config (`nginx/nginx.conf`):** Single upstream `api:5000`, gzip enabled, security headers present, `50r/s` per-IP limit.
- **Ephemeral Voice Storage:** `avatar-engine/output/` uses local disk — migrate to S3/R2 for multi-instance deployment.
