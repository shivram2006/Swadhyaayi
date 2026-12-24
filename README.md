# Swadhyayi

University & college placement preparation and technical skill development SaaS (React 18 + Vite 6 + Tailwind, Express + TypeScript + Zod, MongoDB Atlas, optional Redis, FastAPI voice engine).

## Local Development

```bash
npm ci
# Copy .env.example to .env and fill local values (never commit .env)
npm run dev:server
npm run dev:client
```

For tests without Docker, the project uses `mongodb-memory-server` (in-memory local MongoDB) and unit mocks. Code execution defaults to `CODE_EXECUTION_PROVIDER=disabled` (no host execution and no Docker required).

## Render Deployment Guide

### Backend API Web Service (Node Runtime)
- **Root Directory:** *(leave blank — monorepo root)*
- **Build Command:** `npm ci --include=dev && npm run build --workspace=server`
- **Start Command:** `npm run start --workspace=server`
- **Health Check Path:** `/api/health`
- **Readiness Check Path:** `/api/ready` (`200` when MongoDB connected, `503` otherwise)
- **Required Env Vars (names only):** `NODE_ENV=production`, `MONGO_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CLIENT_URL`, `TRUST_PROXY_HOPS`, `COOKIE_SAMESITE` (`none` for cross-site Render static + API subdomains)
- **Optional Env Vars:** `REDIS_URL`, `RATE_LIMIT_FAIL_CLOSED`, `API_RATE_LIMIT_MAX`, `WEB_CONCURRENCY` (requires `REDIS_URL` if `> 1`), `CODE_EXECUTION_PROVIDER` (`disabled` | `judge0`), `JUDGE0_URL`, `JUDGE0_API_KEY`, `JUDGE0_API_HOST`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `AVATAR_ENGINE_URL`, `AVATAR_ENGINE_API_KEY`

### Frontend Static Site
- **Root Directory:** `client`
- **Build Command:** `npm run build`
- **Publish Directory:** `dist`
- **Env Vars:** `VITE_API_URL=https://<your-api>.onrender.com/api/v1`

> Note: On Render's free tier, web services sleep after inactivity. Upgrade to a paid instance to avoid cold starts.
> Note: `server/Dockerfile` is temporarily retained only until the Render API service is confirmed switched to the native **Node** runtime.

## Automated Tests

```bash
npm run test --workspace=server
npm run test --workspace=client
npm run build --workspace=server
npm run build --workspace=client
```
