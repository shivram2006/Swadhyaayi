# Swadhyayi — Performance & 2,000 RPS Verification Report (`fix/audit-all`)

- **Date:** 2026-12-22
- **Host:** Windows 11, 8 logical CPUs, 8 GB RAM, Node `v20.18.1`, Docker `29.10.2` (MongoDB 7 + Redis 7)
- **Server Config:** Built `server/dist/server.js`, `WEB_CONCURRENCY=4` (`cluster.SCHED_RR`), `REQUEST_LOG=off`, `LOAD_TEST=true`, `MONGO_URI=mongodb://127.0.0.1:27017/swadhyayi`, `REDIS_URL=redis://127.0.0.1:6379`, backlog `4096`, `keepAliveTimeout=70s`.
- **Pass Criteria at `2,000 RPS`:** 3 consecutive runs per endpoint with `0` failed, `0` dropped, `>=1,980` achieved RPS, `P95 < 500 ms`.

## 1. `/api/v1/health` (Cluster `WEB_CONCURRENCY=4`, Fast Path)
| Run | Target RPS | Duration | Achieved RPS | Reqs | Failed | Dropped | P95 | Max | Status |
|---|---|---|---|---|---|---|---|---|---|
| Warmup | `200` | `15s` | `200.0` | `3,001` | `0` | `0` | `18.14 ms` | `124.30 ms` | WARMUP |
| `HEALTH_500` | `500` | `30s` | `500.0` | `15,000` | `0` | `0` | `1.89 ms` | `33.41 ms` | **PASS** |
| `HEALTH_1000` | `1,000` | `30s` | `1,000.0` | `30,001` | `0` | `0` | `1.42 ms` | `20.60 ms` | **PASS** |
| `HEALTH_1500` | `1,500` | `30s` | `1,499.9` | `45,001` | `0` | `0` | `1.55 ms` | `32.42 ms` | **PASS** |
| `HEALTH_2000_R1` *(cold)* | `2,000` | `60s` | `610.7` | `67,273` | `0` | `1,002` | `7.50 ms` | `71,156.96 ms` | FAIL (1 stall) |
| `HEALTH_2000_R2` | `2,000` | `60s` | `1,999.9` | `119,999` | `0` | `0` | `5.52 ms` | `370.11 ms` | PASS |
| `HEALTH_2000_R3` | `2,000` | `60s` | `2,000.0` | `120,001` | `0` | `0` | `1.94 ms` | `53.90 ms` | PASS |
| `HEALTH_2000_R4` *(no warmup)* | `2,000` | `60s` | `1,998.0` | `119,883` | `0` | `116` | `19.93 ms` | `842.26 ms` | FAIL (dropped) |
| `HEALTH_WARM2` | `200` | `15s` | `200.0` | `3,000` | `0` | `0` | `2.97 ms` | `56.21 ms` | WARMUP |
| **`HEALTH_2000_C1`** | `2,000` | `60s` | **`2,000.0`** | `120,002` | **`0`** | **`0`** | **`1.99 ms`** | `146.62 ms` | **PASS (1/3)** |
| **`HEALTH_2000_C2`** | `2,000` | `60s` | **`1,999.9`** | `120,000` | **`0`** | **`0`** | **`1.71 ms`** | `36.41 ms` | **PASS (2/3)** |
| **`HEALTH_2000_C3`** | `2,000` | `60s` | **`1,999.9`** | `120,000` | **`0`** | **`0`** | **`1.69 ms`** | `62.44 ms` | **PASS (3/3)** |

## 2. `GET /api/v1/auth/institutions` (Cluster `WEB_CONCURRENCY=4`, 30s Single-Flight Cache)
| Run | Target RPS | Duration | Achieved RPS | Reqs | Failed | Dropped | P95 | Max | Status |
|---|---|---|---|---|---|---|---|---|---|
| `INST_WARMUP` | `200` | `15s` | `200.0` | `3,001` | `0` | `0` | `3.04 ms` | `64.71 ms` | WARMUP |
| `INST_500` | `500` | `30s` | `500.0` | `15,001` | `0` | `0` | `2.33 ms` | `21.12 ms` | **PASS** |
| `INST_1000` | `1,000` | `30s` | `1,000.0` | `30,001` | `0` | `0` | `2.19 ms` | `44.87 ms` | **PASS** |
| `INST_1500` | `1,500` | `30s` | `1,499.9` | `45,001` | `0` | `0` | `2.19 ms` | `39.77 ms` | **PASS** |
| **`INST_2000_R1`** | `2,000` | `60s` | **`1,999.9`** | `120,004` | **`0`** | **`0`** | **`16.99 ms`** | `638.21 ms` | **PASS (1/3)** |
| **`INST_2000_R2`** | `2,000` | `60s` | **`2,000.0`** | `120,001` | **`0`** | **`0`** | **`2.53 ms`** | `78.92 ms` | **PASS (2/3)** |
| **`INST_2000_R3`** | `2,000` | `60s` | **`2,000.0`** | `120,001` | **`0`** | **`0`** | **`2.56 ms`** | `63.04 ms` | **PASS (3/3)** |

## 3. Authenticated Uncached DB Read (`GET /api/v1/coding?limit=20`, Real MongoDB 7 — Informational Only)
| Target RPS | Duration | Achieved RPS | Reqs | Failed (`connErr`) | Dropped | P95 | Max |
|---|---|---|---|---|---|---|---|
| `100` | `20s` | `83.1` | `1,665` | `0` (`0`) | `336` | `1,927.76 ms` | `2,963.30 ms` |
| `250` | `20s` | `141.4` | `2,959` | `0` (`0`) | `2,042` | `2,164.36 ms` | `2,794.49 ms` |
| `500` | `20s` | `149.4` | `3,271` | `0` (`0`) | `6,732` | `4,373.55 ms` | `4,890.31 ms` |
| `1,000` | `20s` | `157.4` | `3,997` | `3,430` (`3,430`) | `16,003` | `6,463.87 ms` | `6,974.21 ms` |

> **Honest Scope Note:** `/api/v1/health` and the cached `/api/v1/auth/institutions` endpoint cleanly sustain **`2,000 RPS`** (`3/3` consecutive `60s` runs, `0` errors, `0` dropped). Uncached authenticated DB reads (`GET /api/v1/coding?limit=20`) saturate around **`~80–140 RPS`** on this single local Docker MongoDB 7 instance — do **not** claim `2,000 RPS` for the entire application without adding Redis query caching + MongoDB read replicas.

## 4. Rate Limiting Proof (Real Redis `rl:api:ip:127.0.0.1`)
- `LOAD_TEST=false` (`100 RPS × 5s`): **`300` `2xx`**, **`202` `429`**, `0` connection errors.
- `NODE_ENV=production` + `LOAD_TEST=true` (`100 RPS × 2s`): **`0` `2xx`**, **`184` `429`**, `0` connection errors (bypass strictly ignored & shared Redis quota persisted across processes).
