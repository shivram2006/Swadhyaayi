# Swadhyayi Networking & Infrastructure Audit Report

**Audit Date:** 2026-12-24  
**Scope:** Local loopback (`127.0.0.1`), repository infrastructure configs (`nginx/nginx.conf`, `docker-compose.yml`, `docker-compose.dev.yml`, `client/Dockerfile`, `server/Dockerfile`).

## 1. Local Ports & DNS
- **Listening Ports (baseline before/after audit):** None of `80, 443, 3000, 4173, 5000, 5060, 6379, 8001, 8080, 27017` left open after audit cleanup.
- **Docker Daemon:** `com.docker.service` is `Stopped`; named pipe `//./pipe/dockerDesktopLinuxEngine` absent.
- **DNS (`nslookup localhost`):** Host DNS server (`fe80::4663:c2ff:fe3a:cd20`) returned `Non-existent domain` for `localhost` (normal Windows hosts-file behavior — `localhost` resolves via OS resolver rather than upstream DNS; proxy correctly targets `127.0.0.1` instead of `localhost` to avoid IPv6 fallback delays).

## 2. HTTP & Proxy Verification (Live Local Express)
- **Keep-Alive:** `Connection: keep-alive`, Express server sets `keepAliveTimeout = 70_000 ms` and `headersTimeout = 75_000 ms` (safely above Nginx `keepalive_timeout 65`).
- **Compression:** `compression({ threshold: 1024 })` active; `/api/v1/health` and `/` returned uncompressed (`< 1024 bytes` threshold, expected).
- **Helmet Headers:** `X-Powered-By` stripped; `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `HSTS`, `COOP`, `CORP` active.
- **Trust Proxy:** `app.set('trust proxy', 1)` configured for Render/Nginx.

## 3. Reverse Proxy & Container Config Audit (`nginx/nginx.conf`, `docker-compose.yml`)
- **TLS Configuration:** Port `80` redirects `301` to HTTPS; Port `443` enables `http2`, `TLSv1.2 TLSv1.3`, `ssl_prefer_server_ciphers on`, and HSTS (`max-age=31536000; includeSubDomains`). *(Live TLS handshake via `openssl` not executed — `openssl` not in PATH and Nginx container offline.)*
- **Server Tokens:** `server_tokens off` enabled.
- **Duplicate Header Prevention:** `proxy_hide_header` configured on `/api/` and `/`. *(Minor gap: `COOP` and `CORP` not explicitly set/hidden in Nginx.)*
- **Rate Limiting:** `limit_req_zone` defined at `50r/s` (`limit_req_status 429`), **but `limit_req` inside `location /api/` is currently commented out** for load testing (`BUG-NEW-01`).
- **Docker Compose Isolation:** `mongo`, `redis`, `sandbox-worker`, `api`, and `client` publish **no** host ports in `docker-compose.yml`; only `nginx` (`80`/`443`) is public. Only `sandbox-worker` mounts `/var/run/docker.sock`.
- **Secrets Injection:** `docker-compose.yml` enforces `${VAR:?}` for Mongo, Redis, JWT, and Sandbox secrets.
- **Pre-built Image Caveat:** `docker-compose.yml` references `swadhyayi-sandbox:1.0` without building it in compose (must be built before `docker compose up`).

## 4. External / Production Infrastructure
- **Public DNS / MX / SPF / DKIM / DMARC / Live SSL Certificate / Port Scan:** **NOT TESTED** (no authorized production hostname configured in repo docs — see `BUG-AUD-12`).
