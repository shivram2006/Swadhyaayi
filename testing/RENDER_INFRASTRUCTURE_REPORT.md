# Swadhyayi Render Infrastructure Audit Report

**Audit Date:** 2026-12-24 (read-only lightweight GET/HEAD/DNS checks only — zero deploys, zero changes, zero load tests against Render)  
**No-Docker Policy:** Confirmed. Zero Dockerfiles added; `server/Dockerfile` retained only until Render API runtime is confirmed set to **Node**.

## 1. Discovered Render Architecture

| Component | URL | Render Service Type | DNS / Edge | Current Live Status |
|---|---|---|---|---|
| **Frontend** | `https://swadhyaayi-1-521o.onrender.com` | Static Site | `gcp-us-west1-1.origin.onrender.com` (Cloudflare `DEL`, `HTTP/3`) | `200 OK` (serving **stale `2026-12-22 08:18:59 UTC`** build) |
| **Backend API** | `https://swadhyayi-backend.onrender.com` | Web Service (Node/Docker TBD) | `gcp-us-west1-1.origin.onrender.com` (Cloudflare `DEL`, `HTTP/3`) | `200 OK` on `/api/health` (**`uptime: 7.14s` — woke from sleep in ~16s**) |
| **Voice Engine** | `https://swadhyayi-voice.onrender.com` | Web Service | Render | **TIMED OUT (`>25s`)** — likely sleeping on free tier or unavailable |
| **Blueprint (`render.yaml`)** | — | Not present in repo | — | Managed manually via Render Dashboard |
| **Database** | External MongoDB Atlas (per repo config) | External | — | **Not probed directly** (strict safety rule) |

## 2. Live Findings (Critical / High / Medium)

| ID | Severity | Service | Finding & Evidence | Remediation |
|---|---|---|---|---|
| **RND-01** | **Critical** | Backend & Frontend | **Old unpatched build is still live on Render.** `/api/ready` → `404`, `/api/v1/features` → `404`, frontend `last-modified: Tue, 22 Dec 2026`. That means the old free-marks defect, old rate-limit config, `axios` moderate vuln, and weak password policy remain live until `fix/no-docker` is merged, pushed, and deployed. | Review `fix/no-docker`, merge, push, and trigger Render deploys for both services. |
| **RND-02** | **High** | Frontend Static Site | **Missing security headers on live Render Static Site.** `curl -D - https://swadhyaayi-1-521o.onrender.com/login` returned `HSTS` and `X-Content-Type-Options: nosniff`, but **NO `Content-Security-Policy`, NO `X-Frame-Options`, NO `Referrer-Policy`, NO `Permissions-Policy`**. Render Static Sites do **not** read `client/public/_headers` automatically. | Configure these 4 headers directly in **Render Dashboard → Static Site → Headers** (see exact values in `client/public/_headers`). |
| **RND-03** | **Medium** | Backend & Voice | **Free-tier cold-start sleep confirmed.** `/api/health` took ~`16s` to wake (`uptime: 7.14s`); voice engine timed out at `25s`. | Upgrade Backend (and Voice, if used in live demos) to paid non-sleeping Render instances for production SLA. |
| **RND-04** | **Medium** | Cross-Origin Auth | Frontend (`swadhyaayi-1-521o.onrender.com`) and Backend (`swadhyayi-backend.onrender.com`) are **separate origins**. Refresh cookies require `COOKIE_SAMESITE=none` + `Secure` (and strict browsers may block third-party cookies). | Verify login + page reload on Chrome/Safari/Firefox live, or put both behind one custom domain. |
| **RND-05** | **Medium** | Backend Runtime | `RENDER_API_RUNTIME` is unconfirmed (`server/Dockerfile` still present). | Confirm Backend Runtime is **Node** (`npm ci --include=dev && npm run build --workspace=server` / `npm run start --workspace=server`), then remove `server/Dockerfile`. |
| **RND-06** | **Low** | Reverse Proxy | `TRUST_PROXY_HOPS=1` must be verified against live Render logs so rate limiters see real client IPs instead of Cloudflare/Render proxy IP. | Test from phone cellular + Wi-Fi after deploying `fix/no-docker`. |

## 3. Verified Live Controls (PASS)
- **HTTPS / TLS / HSTS:** Both Frontend (`max-age=315360000; includeSubdomains; preload`) and Backend (`max-age=31536000; includeSubDomains`) enforce HSTS over Cloudflare `HTTP/3` (`alt-svc: h3=":443"`).
- **Backend Security Headers (Helmet):** Live `/api/health` returns `Content-Security-Policy`, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `COOP: same-origin`, `CORP: same-origin`, `Referrer-Policy: no-referrer`, `X-XSS-Protection: 0`, and strips `X-Powered-By`.
- **DNS Resolution:** Both hostnames resolve cleanly to Cloudflare/Render edge IPs (`216.24.57.16`, `216.24.57.18`).
- **CDN Caching:** Frontend HTML uses `Cache-Control: public, max-age=0, s-maxage=300` + `vary: Accept-Encoding`; Backend API uses `cf-cache-status: DYNAMIC`.

## 4. Untested / Owner-Only Render Checks
- Live Render Dashboard env-var values (never exposed/accessed).
- Live Render deployment/startup logs, CPU/RAM metrics, and Atlas tier/connection limits.
- Live authenticated cookie persistence & `TRUST_PROXY_HOPS` validation on production.
