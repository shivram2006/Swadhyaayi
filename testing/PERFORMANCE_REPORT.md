# Swadhyayi — Performance & Load Testing Report

- **Tools Used:** Grafana `k6 v2.4.0` (`testing/reports/k6/controlled-summary.json`), Playwright Navigation Timing API, Node.js HTTP keep-alive generator.
- **Target Host Hardware:** `8 logical CPUs`, `8 GB RAM` (`7,933 MB`), Windows 11.

## 1. Frontend Timing (`Playwright`, `/dashboard/student`)
- **TTFB:** `24 ms`
- **DOMContentLoaded:** `925 ms`
- **Load Complete:** `939 ms`
- **First Contentful Paint (FCP):** `1,200 ms`
- **Production JS Bundle:** Split via `manualChunks`: `index 531.36 kB` (`118.38 kB` gzip) · `vendor 182.18 kB` · `http 59.15 kB` · `icons 40.84 kB` *(down from single `817.01 kB` chunk)*
- **LCP / INP / CLS:** **NOT TESTED** (`lighthouse` CLI not installed).

## 2. Grafana k6 Controlled Load Test (`10 → 500 RPS`, `2s`/stage)
- **Endpoint:** Stateless `GET http://127.0.0.1:5000/api/health` (zero DB load against Atlas).
- **Total Requests:** `963` (`88.86/s` overall avg) · **Checks:** `1,926 / 1,926` (`100.00%`)
- **Error Rate:** **`0.00%`** (`0` failed)
- **Dropped Iterations:** `356` (`32.85/s`)
- **Latency:** Avg `440.45 ms` · Min `1.44 ms` · Med `593.28 ms` · P90 `854.26 ms` · **P95 `955.52 ms` (BREACHED `<500ms`)** · P99 `1.14 s` · Max `1.27 s`
- **Round 2 (concurrent ZAP + Playwright + Vitest CPU contention):** `548` requests, `1` timeout (`0.18%`), `P95: 3.87 s`, `P99: 4.69 s` — **safety `abortOnFail` circuit-breaker triggered cleanly and halted the run!** (`testing/reports/k6/controlled-summary-r2.json`)

## 3. Earlier Staged Load Baseline (`10 → 5,000 RPS`, Node.js Keep-Alive)
- **`10 → 500 RPS`:** `0.00%` error rate, `100%` `2xx`, P95 `13.7–62.0 ms`, CPU `25.5% → 73.9%`.
- **`1,000 → 5,000 RPS`:** Hit in-memory `express-rate-limit` (`1,000 req / 15 min` per IP → `429`), peaking at `1,854 RPS` (fast `429`s) and saturating CPU (`99%`, `16–24` socket errors at `4k–5k RPS`, P95 `1,920–2,235 ms`).

## 4. Key Optimization Recommendations
1. Add Redis-backed rate limiting + leaderboard/question caching before horizontal scaling.
2. Add `React.lazy` + `Suspense` route-level code splitting in `client/src/App.tsx`.
3. Move code execution, ATS parsing, and Piper TTS jobs to async BullMQ worker queues.
4. Run full `k6` staging tests from a **separate** load-generator machine against multi-instance staging infrastructure.
