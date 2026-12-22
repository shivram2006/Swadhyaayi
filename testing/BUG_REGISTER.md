# Swadhyayi — Open Bug Register

| Bug ID | Title | Category | Severity | Affected Component | Reproduction / Actual Result | Recommended Fix |
|---|---|---|---|---|---|---|
| **BUG-ENT-01** | `SandboxRunner` runs untrusted code on host OS | Security | **Critical** | `server/src/modules/coding/runner/sandboxRunner.ts` | `process.env` is stripped, but host filesystem/network remain accessible to student code | Move to Docker (`--network none`, cgroups) or Judge0 |
| **BUG-ENT-02** | `npm audit` critical/high dependency CVEs | Security | **Critical** | `server/package.json`, `client/package.json` | `mongodb`, `mongoose`, `tinypool`, `vitest` (Critical); `zod` (High) | Plan safe major upgrades (`mongoose`, `zod`, `vitest`) and re-audit |
| **BUG-ENT-03** | 4 server Vitest files failing (`7` tests) | Backend Tests | **High** | `assessment_ecosystem.test.ts`, `subscription_ecosystem.test.ts`, `sandbox_runner.test.ts`, `codingJudge.test.js` | Mock mismatch (`QuestionCoding.find(...).lean`), timeout waiting for `Institution.find` mock, C++ `g++` compile/timeout | Update stale mocks & install/configure `g++` in test env |
| **BUG-ENT-04** | k6 `P95` exceeds `500ms` at `500 RPS` ramp | Performance | **High** | `server/` (`:5000/api/health`) | `p(95)=955.52ms`, `356` dropped iterations on single dev node | Multi-instance horizontal scaling + Redis rate-limit store |
| **BUG-ENT-05** | Frontend missing `X-Frame-Options` & `X-Content-Type-Options` | Security | **Medium** | `client/vite.config.ts`, `_headers`, `vercel.json` | **FIXED & VERIFIED (ZAP Round 2: Low `0`, Anti-clickjacking & nosniff resolved; CSP header remains on frontend)** | Add CSP header at static-site host |
| **BUG-ENT-06** | Google Fonts missing SRI (`integrity`) attribute | Security | **Medium** | `client/index.html` | Reported by OWASP ZAP passive scan | Self-host fonts or add SRI hashes |
| **BUG-ENT-07** | Vite binds only to IPv6 `::1`, refusing `127.0.0.1:3000` | Networking | **Low** | `client/vite.config.ts` | **FIXED & VERIFIED (`0.0.0.0:3000`, `curl 127.0.0.1:3000` → `200 OK`)** | Done |
| **BUG-ENT-08** | Orphaned subscription record `6b0537be3583bf14f57698d7` | Data Quality | **Low** | MongoDB `subscriptions` | No matching `Institution` doc (`name: null`) | Clean up stale dev seed records in MongoDB |
| **BUG-ENT-09** | `avatar-engine` Pytest unavailable in global Python | Testing | **Low** | `avatar-engine/` | `No module named pytest` | Create isolated venv for `avatar-engine` with `pytest` |
| **BUG-ENT-10** | Duplicate `Aarav Patel` seed records & `#4` rank display | Data Quality | **Low** | Seed data / `/admin/students` | Two rows share name `Aarav Patel` and show rank `#4` of 3 | Deduplicate seed users and recompute rank dynamically |
