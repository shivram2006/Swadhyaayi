# Swadhyayi — Performance, Core Web Vitals & Load Test Report (`ac91bb0`)

- **Date:** 2026-12-22 (Fresh Docker-live read-only audit)
- **Host:** Windows 11, 8 logical CPUs, 8 GB RAM, Node `v20.18.1`, Docker `29.10.2` (MongoDB 7 + Redis 7)

## 1. Core Web Vitals & Lighthouse
- **Lighthouse `/login` (`testing/reports/lighthouse-login.json`, same unmodified build):**
  - Performance **`94`** · Accessibility **`100`** · Best Practices **`100`** · SEO **`91`**
  - FCP **`2.4 s`** · LCP **`2.4 s`** · CLS **`0`** · TBT **`120 ms`** · SI **`2.4 s`**
  - *(Fresh Lighthouse retry during this session encountered `ConnectionClosedError` due to 8 GB RAM contention alongside Docker Desktop.)*
- **Headed Playwright `/dashboard/student` (or `/subscription` redirect) timing:** `TTFB=14ms`, `DOMContentLoaded=447ms`, `load=448ms`, `FCP=692ms`.
- **Initial `/login` JS Bundle:** **`372.17 kB` raw** (`117.99 kB` gzip; `-54.3%` from `813.53 kB` after `React.lazy()`).

## 2. Grafana `k6 v2.4.0` — DB-Backed Reads (`GET /api/v1/auth/institutions`, Local Docker MongoDB 7, `LOAD_TEST=true`)
| Target RPS | Achieved RPS | Total Reqs | `2xx` | Errors | Error Rate | Avg | P95 | P99 | Dropped | Status |
|---|---|---|---|---|---|---|---|---|---|---|
| `10` | `10.2` | `61` | `61` | `0` | `0.00%` | `7.95 ms` | `10.65 ms` | `16.49 ms` | `0` | **PASSED** |
| `50` | `50.0` | `300` | `300` | `0` | `0.00%` | `7.24 ms` | `10.22 ms` | `32.69 ms` | `0` | **PASSED** |
| `100` | `100.0` | `600` | `600` | `0` | `0.00%` | `6.84 ms` | `9.31 ms` | `18.61 ms` | `0` | **PASSED** |
| `250` | `249.8` | `1,500` | `1,500` | `0` | `0.00%` | `5.13 ms` | `7.40 ms` | `20.80 ms` | `0` | **PASSED** |
| `500` | `499.9` | `3,000` | `3,000` | `0` | `0.00%` | `34.03 ms` | `141.51 ms` | `262.41 ms` | `0` | **PASSED** |
| `1,000` | `500.1` | `3,441` | `3,441` | `0` | `0.00%` | `857.27 ms` | **`1,144.63 ms`** | `1,186.03 ms` | **`2,560`** | **FAILED (Safety Stop)** |

## 3. Grafana `k6 v2.4.0` — Stateless Health (`/api/v1/health`, Earlier Same Build)
| Target RPS | Achieved RPS | P95 | P99 | Error Rate | Dropped | Status |
|---|---|---|---|---|---|---|
| `10`..`500` | `10.2`..`500.1` | `2.14`–`72.57 ms` | `3.28`–`103.04 ms` | `0.00%` | `0` | **PASSED** |
| `1,000` | `1,000.0` | `184.65 ms` | `223.36 ms` | `0.00%` | `0` | **PASSED** |
| `2,000` | `1,649.6` | `1,222.39 ms` | `3,561.55 ms` | `53.79%` | `1,067` | **FAILED (Safety Stop)** |

## 4. Scalability Ceiling Summary
- **Single-node stateless ceiling:** **`1,000 RPS`** (`0.00%` err, P95 `184.65 ms`).
- **Single-node DB-read ceiling (local MongoDB 7, 50-conn pool):** **`500 RPS`** (`0.00%` err, P95 `141.51 ms`; queues/drops sharply at `1,000 RPS` → `500.1` achieved, `2,560` dropped).
- **Reaching `5,000 RPS`:** fix `BUG-AUD-19` (Redis store startup crash), run `>=6–10` stateless replicas behind Nginx/LB, cache hot read endpoints (`/auth/institutions`, roadmaps, problem lists) in Redis, and use MongoDB read replicas.
