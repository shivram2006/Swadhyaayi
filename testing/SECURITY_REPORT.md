# Swadhyayi — Security Assessment Report

- **Scanner:** OWASP ZAP `2.17.1` (Passive Baseline — `testing/reports/zap/zap-passive-report.html`) + `npm audit` + Live OWASP Top 10 Probes + Git Secret Pattern Scan.
- **Active Scan Status:** **NOT TESTED** (staging-only YAML ready at `testing/security/zap-active-staging.yaml`; awaiting explicit approval).

## 1. OWASP ZAP Passive Scan Results (Round 2 Post-Fix)
- **URLs Spidered:** `12` (`http://localhost:3000`, `http://localhost:5000/api/v1`)
- **Summary:** **`0` High · `2` Medium · `0` Low · `1` Informational** *(improved from `3` Med / `1` Low)*
  - `[Medium]` Content Security Policy (CSP) Header Not Set *(frontend `:3000` — backend `:5000` sets CSP via Helmet)*
  - `[Medium]` Sub Resource Integrity Attribute Missing *(Google Fonts link in `client/index.html`)*
  - `[RESOLVED]` Missing Anti-clickjacking Header (`X-Frame-Options: SAMEORIGIN` now live)
  - `[RESOLVED]` X-Content-Type-Options Header Missing (`nosniff` now live)
  - `[Informational]` Modern Web Application

## 2. Dependency Vulnerabilities (`npm audit`)
- **Server (`6 total`):**
  - `mongodb` (**Critical**, transitive)
  - `mongoose` (**Critical**, direct `8.x` — safe patch `8.24.15` available, major fix requires migration)
  - `tinypool` (**Critical**, transitive via `vitest`)
  - `vitest` (**Critical**, direct devDependency)
  - `zod` (**High**, direct `<4.6.6`)
  - `@vitest/mocker` (**Moderate**, transitive)
- **Client (`3 total`):** `tinypool` (Critical), `vitest` (Critical), `@vitest/mocker` (Moderate) — devDependencies only.

## 3. Secret Pattern Scan (`git grep`)
- Checked tracked source files for AWS keys, Stripe/Razorpay live keys, Google API keys, inline MongoDB URIs with passwords, and private keys.
- **Result:** **`0` matches found.**

## 4. Verified Security Controls (PASS)
- SQLi & NoSQLi login payloads rejected (`400`, `7–14 ms`).
- JWT `alg=none` & role tampering rejected (`401`).
- CORS blocks unauthorized origins (`https://evil-attacker.example`).
- Student IDOR (`GET /students/<otherId>`) blocked (`403`).
- `evil.sh` resume upload rejected (`400`).
- `/interview/media/` traversal rejected (`400`).
- `SandboxRunner` strips server secrets (`MONGO=undefined JWT=undefined`).
- Auth rate limiter enforces `429`.

## 5. Open Remediations
- **Critical:** Isolate `SandboxRunner` in Docker/Judge0; upgrade vulnerable `mongoose`, `zod`, `vitest`.
- **High:** Add real Razorpay/Stripe signature verification; add security headers on frontend host.
- **Medium:** Move refresh token to `HttpOnly` cookie only; gate demo quick-login behind `import.meta.env.DEV`.
