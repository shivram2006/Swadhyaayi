# Stage 1: Build (requires repo root build context: context: .)
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
COPY server/package*.json ./server/

RUN npm install --workspace=server

COPY server ./server

WORKDIR /app/server
RUN npm run build

# Stage 2: Production API Runner (NO python3, NO gcc, NO g++ — delegates code exec to sandbox worker)
FROM node:20-slim AS runner

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
COPY server/package*.json ./server/

RUN npm install --omit=dev --workspace=server

COPY --from=builder /app/server/dist ./server/dist

WORKDIR /app/server

ENV NODE_ENV=production
ENV PORT=5000
ENV HOST=0.0.0.0

EXPOSE 5000

USER node

CMD ["node", "dist/server.js"]

# Stage 3: Isolated Sandbox Worker (ONLY this target installs Docker CLI & mounts docker.sock)
# SECURITY NOTE: Mounting docker.sock equals root access on the host; run this worker on a dedicated VM in production.
FROM node:20-slim AS worker

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    docker.io \
    && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
COPY server/package*.json ./server/

RUN npm install --omit=dev --workspace=server

COPY --from=builder /app/server/dist ./server/dist

WORKDIR /app/server

ENV NODE_ENV=production
ENV SANDBOX_WORKER_PORT=5060

EXPOSE 5060

CMD ["node", "dist/sandboxWorker.js"]
