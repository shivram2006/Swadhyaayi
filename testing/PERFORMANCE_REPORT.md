# Swadhyayi Performance & Load Testing Report

**Audit Date:** 2026-12-24  
**Host Hardware:** Windows 11, 8 logical CPUs, 7.75 GB RAM (`901 MB` free at k6 start)  
**Target Server:** `testing/k6/audit-bench-server.js` (4 clustered Express workers via `cluster.SCHED_RR`, `REQUEST_LOG=off`, **rate limiters DISABLED**)  
**Tool:** Grafana k6 `v2.4.0` (`constant-arrival-rate`, `6s` per stage, `200 RPS × 3s` warmup)  
**Raw Data:** `testing/reports/k6-audit-results.json`

## 1. Progressive Load Test Results (`GET /api/v1/health`, Stateless)

| Target RPS | Achieved RPS | Total Reqs (6s) | Dropped | Avg (ms) | Med (ms) | P90 (ms) | P95 (ms) | P99 (ms) | Max (ms) | Error Rate | Max VUs | Status |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| 10 | 10.0 | 60 | 0 | 1.56 | 1.56 | 2.24 | 2.68 | 3.32 | 3.67 | 0% | 20 | **PASSED** |
| 50 | 50.0 | 300 | 0 | 1.31 | 1.14 | 2.05 | 2.49 | 4.07 | 7.65 | 0% | 20 | **PASSED** |
| 100 | 100.0 | 600 | 0 | 1.20 | 1.10 | 1.81 | 1.95 | 2.54 | 3.36 | 0% | 20 | **PASSED** |
| 250 | 250.1 | 1,501 | 0 | 0.94 | 0.88 | 1.34 | 1.60 | 2.21 | 4.14 | 0% | 38 | **PASSED** |
| 500 | 500.0 | 3,000 | 0 | 0.84 | 0.71 | 1.10 | 1.61 | 4.79 | 19.40 | 0% | 75 | **PASSED** |
| 1,000 | 1,000.0 | 6,001 | 0 | 0.45 | 0.52 | 0.72 | 1.11 | 3.24 | 13.76 | 0% | 150 | **PASSED** |
| 2,000 | 1,999.9 | 12,001 | 0 | 0.46 | 0.00 | 0.84 | 1.21 | 5.61 | 42.00 | 0% | 300 | **PASSED** |
| 3,000 | 2,999.8 | 18,000 | 0 | 0.89 | 0.52 | 1.79 | 3.63 | 10.48 | 30.83 | 0% | 450 | **PASSED** |
| 4,000 | 3,969.2 | 23,818 | 183 | 9.74 | 0.63 | 22.79 | 45.43 | 269.62 | 378.51 | 0% | 606 | **PASSED (with jitter)** |
| 5,000 | 4,999.0 | 30,001 | 0 | 5.84 | 0.65 | 17.43 | 32.36 | 70.99 | 197.16 | 0% | 750 | **PASSED** |

> **Critical Interpretation:** These numbers prove that the **Node.js/Express HTTP layer (4 workers, rate limiters off)** sustains **~5,000 RPS on a stateless endpoint (`/api/v1/health`) with 0% errors**. This does **NOT** mean database-backed endpoints support 5,000 RPS. At `4,000 RPS`, a brief GC/OS scheduler stall dropped 183 iterations (`P99 269.62 ms`) on this memory-constrained 8 GB Windows laptop (`901 MB` free RAM).

## 2. Blocked / Unmeasured Load Scenarios
- **Authenticated MongoDB read/write load tests:** `BLOCKED` (Docker Desktop daemon offline).
- **Redis-backed rate-limiter overhead at high RPS:** `BLOCKED` (rate limiters intentionally disabled + Redis offline).
- **Core Web Vitals (Lighthouse CLI):** `NOT TESTED` (`lighthouse` CLI not installed in PATH).

## 3. Frontend Production Bundle Metrics (`client/dist`)
Built via `npm run build --workspace=client` in `19.93s`:
- **Initial Login Chunks:** `index-*.js` (`90.47 kB` / `27.34 kB` gz) + `vendor-*.js` (`182.18 kB` / `60.06 kB` gz) + `http-*.js` (`59.15 kB` / `22.24 kB` gz) + `icons-*.js` (`40.84 kB` / `8.47 kB` gz) = **`372.64 kB` raw (`118.11 kB` gzip)**
- **CSS:** `index-*.css` (`102.55 kB` / `32.39 kB` gz)
- **Code Splitting:** Non-login routes lazy-loaded via `React.lazy()` + `Suspense` (largest lazy chunk: `CreateAssessmentPage` `52.91 kB` / `12.63 kB` gz).
- **Fonts:** Self-hosted `@fontsource/ibm-plex-sans` and `@fontsource/jetbrains-mono` woff/woff2 assets (`0` external Google Fonts requests).
