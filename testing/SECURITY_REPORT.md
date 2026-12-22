# Swadhyayi — Security Assessment Report (`fix/audit-hardening` @ `ac91bb0`)

- **Audit Date:** 2026-12-22 (Fresh Docker-live read-only audit)

## 1. Automated Scans Executed
- **`npm audit`:**
  - Server: **`0` Critical · `0` High · `0` Moderate · `0` Low** (`total: 0`)
  - Client: **`0` Critical · `0` High · `0` Moderate · `0` Low** (`total: 0`)
- **Static Secret Scan (`git grep`):**
  - AWS (`AKIA*`), Razorpay live (`rzp_live_*`), Stripe live (`sk_live_*`), private keys: **CLEAN (`0` matches)**
  - **MATCH (`BUG-AUD-01`, CRITICAL):** `docker-compose.yml:53-54` contains hardcoded production-labeled JWT secrets (`swadhyayi_production_access_secret_super_secure_key_2026`, `swadhyayi_production_refresh_secret_super_secure_key_2026`).
- **OWASP ZAP `2.17.1` Active Scan (`testing/reports/zap/zap-active-local.json`, local Docker MongoDB `http://127.0.0.1:5000/api/v1`):**
  - **High:** `0` · **Medium:** `0` · **Low:** `1` (`Cookie No HttpOnly Flag` — expected JS-readable double-submit `csrfToken`; `refreshToken` IS `HttpOnly`) · **Informational:** `2` (`Session Management Response Identified`, `User Agent Fuzzer`).
- **OWASP ZAP `2.17.1` Passive Scan (`testing/reports/zap/zap-passive-prod.json`, prod preview):**
  - **High:** `0` · **Low:** `0` · **Medium:** `2` (CSP nuances: `Wildcard Directive`, `style-src unsafe-inline`) · **Info:** `1`.

## 2. Live Security Probes (`127.0.0.1:5000` Local Docker DB)
| Probe | Expected | Actual | Status |
|---|---|---|---|
| `GET /api/v1/auth/me` unauthenticated | `401` | `401` | **PASSED** |
| `GET /api/v1/auth/me` forged JWT `alg=none` | `401` | `401` | **PASSED** |
| `GET /api/v1/interview/media/..%2F..%2Fetc%2Fpasswd` | `400` | `400` | **PASSED** |
| `POST /api/v1/auth/login` malformed JSON `{bad` | `400` | `400` | **PASSED** |
| `GET /api/v1/nope` unknown route | `404` | `404` | **PASSED** |
| Hardened Docker Sandbox (`testing/sandbox-attacks.js`) | `10/10` | **`9/10`** (`attack-huge-output` hit `BUG-AUD-20`) | **PARTIAL FAIL** |

## 3. Critical & High Open Findings
1. **CRITICAL (`BUG-AUD-19`):** Server crashes synchronously on boot whenever `REDIS_URL` is configured (`Error: REDIS_UNAVAILABLE` in `rateLimiters.ts:102` during `RedisStore` constructor).
2. **CRITICAL (`BUG-AUD-01`):** Hardcoded JWT secrets in `docker-compose.yml:53-54`.
3. **HIGH (`BUG-AUD-02`):** MongoDB/Redis ports exposed on `0.0.0.0` without auth in `docker-compose.yml`.
4. **HIGH (`BUG-AUD-03`):** `REDIS_HOST`/`REDIS_PORT` vs `REDIS_URL` mismatch in `docker-compose.yml` & `ci.yml`.
5. **HIGH (`BUG-AUD-04`, `BUG-AUD-05`):** Missing security headers in `client/Dockerfile` & missing TLS/CSP in `nginx/nginx.conf`.
6. **HIGH (`BUG-AUD-06`):** `server/Dockerfile` lacks Docker CLI/worker & retains unused `python3`/`gcc`/`g++`.
7. **HIGH (`BUG-AUD-16`):** Cross-host `csrfToken` cookie mismatch drops session on hard reload across different origins.
8. **MEDIUM (`BUG-AUD-20`):** Outer stdout buffer cap truncates JSON wrapper on huge sandbox output (`code 0`).
