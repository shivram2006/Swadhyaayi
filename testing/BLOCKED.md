# Blocked Items

Items that could not be completed due to missing admin elevation, reboot requirements, external keys, or hard environment limits.

| Task | Reason | Required User Action |
|---|---|---|
| Phase 0 / 1.1 / 1.3 (Live Docker containers) | Docker Desktop & WSL2 are not installed/active on this Windows 11 host (`wsl --status` hung; installing Docker Desktop requires admin UAC + reboot). `SandboxRunner` is fully hardened to Docker-only (`503` fail-closed, never runs on host), and `docker-compose.dev.yml` + `docker/sandbox/Dockerfile` are ready. Because Docker is absent, live execution tests in `server/tests/unit/sandbox_runner.test.ts` and test #8 of `server/tests/codingJudge.test.js` fail with `503 SANDBOX_UNAVAILABLE` (kept intact, not skipped/weakened). | Install Docker Desktop with WSL2 backend (admin + reboot), then run `docker build -t swadhyayi-sandbox:1.0 docker/sandbox` and `docker compose -f docker-compose.dev.yml up -d`. |
