# Blocked Items

Items that could not be completed due to missing external credentials or lack of an authorized production domain.

| Task | Reason | Required User Action |
|---|---|---|
| Phase 2.4 (Live Razorpay checkout) | Live/test Razorpay credentials (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`) are not present in `.env`. All server-side order creation, raw-body HMAC verification, idempotency, ownership binding, and production `402` lockout are implemented and verified with mocked signatures (`7/7` pass). | Add `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` (test mode first) to `server/.env` and Render environment variables. |
| Production TLS / DNS check (`NET-04`) | No live production domain was authorized for active network/TLS checks. | Run TLS/DNS check against the deployed production URL once live. |

> **All Docker & local-DB items are now UNBLOCKED and VERIFIED (2026-12-22):**
> - Docker `29.10.2` / Compose `v5.8.1` live; `swadhyayi-mongo-dev` (Mongo 7, `127.0.0.1:27017`) & `swadhyayi-redis-dev` (Redis 7, `127.0.0.1:6379`) healthy.
> - `swadhyayi-sandbox:1.0` built; `testing/sandbox-attacks.js` **`10/10` PASS**, `sandbox_runner.test.ts` **`7/7` PASS** (standalone), `codingJudge.test.js` **`8/8` PASS**, `sandbox_isolation.test.ts` **`3/3` PASS**.
> - Authenticated Playwright `TC-01`, `TC-02`, `TC-03a`, `TC-03b`, `TC-03c` **`5/5` PASS** on `http://localhost:3000` (`ConsoleErrors=0`, `FailedReqs=0`).
> - OWASP ZAP `2.17.1` active scan on local Docker DB (`127.0.0.1:5000/api/v1`): **`0 High / 0 Medium / 1 Low`** (expected JS-readable `csrfToken` cookie).
> - Grafana `k6` DB-read benchmark (`GET /api/v1/auth/institutions` on local Docker MongoDB): **`500 RPS` clean** (`3,001` `2xx`, `0.00%` error, P95 **`18.86 ms`**, `0` dropped).
