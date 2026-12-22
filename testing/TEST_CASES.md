# Swadhyayi — Audit Test Cases Catalog

| ID | Category | Test Case | Target | Mode |
|---|---|---|---|---|
| FE-01 | Frontend | `/login` renders cleanly with self-hosted fonts & zero console errors | `127.0.0.1:4173/login` | Headed Chromium |
| FE-02 | Frontend | `/login` empty form & invalid email client validation | `127.0.0.1:4173/login` | Headed Chromium |
| FE-03 | Frontend | Forgot password inline notice works | `127.0.0.1:4173/login` | Headed Chromium |
| FE-04 | Frontend | `/register-student` & `/register-institution` lazy-load & render | `127.0.0.1:4173` | Headed Chromium |
| FE-05 | Frontend | Responsive layout sweep (`360`, `390`, `768`, `1024`, `1366`, `1920`) | `127.0.0.1:4173/login` | Headed Chromium |
| FE-06 | Frontend | Accessibility checks (lang, h1, img alt, button labels, input id/name, keyboard tab) | `127.0.0.1:4173/login` | Headed Chromium |
| FE-07 | Frontend | Cross-browser smoke (Chromium, Firefox, Edge) | `127.0.0.1:4173/login` | Headless CI |
| FE-08 | Frontend | Authenticated student/faculty/admin/super portals (`TC-02`, `TC-03a/b/c`) | Needs local MongoDB | **BLOCKED** |
| BE-01 | Backend | Server Vitest unit & integration suite (`31` files) | `server/tests/` | Local isolated |
| BE-02 | Backend | `codingJudge.test.js` (`node --test`, `8` tests) | `server/tests/` | Local isolated |
| BE-03 | Backend | `avatar-engine` `pytest` suite (`3` tests) | `avatar-engine/tests/` | Local venv |
| BE-04 | Backend | Safe malformed JSON, 404, 401, RBAC, and SQLi/NoSQLi payload checks | Isolated Express `5057` | Zero Atlas |
| BE-05 | Backend | Live Docker Sandbox attack tests (loop/fork/mem/net/env/fs) | Needs Docker Desktop | **BLOCKED** |
| DB-01 | Database | Mongoose schema, index, tenant-filter & pool configuration audit | `server/src/modules/*/*.model.ts` | Static |
| DB-02 | Database | Live query `explain()` / write-persistence / backup restore drill | Needs local MongoDB | **BLOCKED** |
| SEC-01 | Security | `npm audit` on `server` and `client` | `package-lock.json` | CLI |
| SEC-02 | Security | Static secret & hardcoded credential scan across tracked files | Entire repo | `git grep` |
| SEC-03 | Security | OWASP ZAP `2.17.1` passive scan on prod build preview | `127.0.0.1:4173` | Portable ZAP |
| SEC-04 | Security | OWASP ZAP active scan on DB-backed API | Needs local MongoDB | **BLOCKED** |
| SEC-05 | Security | Security headers (`CSP`, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `CORS`) | `4173` & `5057` | `curl` / HTTP |
| SEC-06 | Security | Cookie flags, CSRF double-submit, JWT `alg=none` rejection, Razorpay HMAC | Unit + isolated `5057` | Zero Atlas |
| NET-01 | Networking | Local listening port & interface binding audit (`netstat -ano`) | Host | Windows CLI |
| NET-02 | Networking | Compression (`gzip`), Keep-Alive, HTTP version, CORS preflight | `4173` & `5057` | `curl.exe` |
| NET-03 | Networking | DNS resolution check (`nslookup localhost`) & infra config review (`nginx.conf`, `Dockerfile`, `docker-compose.yml`, `ci.yml`) | Host + repo | Static/CLI |
| NET-04 | Networking | Live production TLS certificate & HTTPS redirect check | No prod URL provided | **NOT TESTED** |
| PERF-01 | Performance | Lighthouse `/login` (LCP, FCP, CLS, TBT, SI, category scores) | `127.0.0.1:4173/login` | Headless Chrome |
| PERF-02 | Performance | Bundle chunk & font asset audit | `client/dist/` | Static |
| LOAD-01 | Load | Grafana k6 progressive ramp `10 → 5,000 RPS` (safety stop on error/latency) | Isolated Express `5058` (`LOAD_TEST=true`) | Zero Atlas |
| LOAD-02 | Load | Grafana k6 burst with `LOAD_TEST=false` proving HTTP `429` | Isolated Express `5059` | Zero Atlas |
| LOAD-03 | Load | k6 DB-read & authenticated write benchmark | Needs local MongoDB | **BLOCKED** |
