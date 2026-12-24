import cluster from 'cluster';
import mongoose from 'mongoose';
import { createApp } from './app';
import { config } from './config';
import { closeRateLimitRedis } from './core/middleware/rateLimiters';
import { CodeExecutor } from './modules/coding/runner/codeExecutor';

const workerCount = Math.max(1, parseInt(process.env.WEB_CONCURRENCY || '1', 10));

const connectWithRetry = async () => {
  const totalPool = Math.max(5, parseInt(process.env.MONGO_MAX_POOL_SIZE || '50', 10));
  const perWorkerMaxPool = Math.max(5, Math.ceil(totalPool / workerCount));
  const perWorkerMinPool = Math.min(
    perWorkerMaxPool,
    Math.max(1, Math.ceil(parseInt(process.env.MONGO_MIN_POOL_SIZE || '5', 10) / workerCount))
  );

  // Fail fast on queries while MongoDB is disconnected instead of buffering for 10s
  mongoose.set('bufferCommands', false);

  let attempt = 0;
  while (true) {
    try {
      attempt += 1;
      console.log(
        `[SWADHYAYI] [pid=${process.pid}] Connecting to MongoDB at:`,
        config.mongoUri.replace(/:([^:@]+)@/, ':****@'),
        `(pool=${perWorkerMinPool}..${perWorkerMaxPool}, attempt=${attempt})`
      );
      await mongoose.connect(config.mongoUri, {
        serverSelectionTimeoutMS: 5000,
        maxPoolSize: perWorkerMaxPool,
        minPoolSize: perWorkerMinPool,
        socketTimeoutMS: 45000,
      });
      console.log(`[SWADHYAYI] [pid=${process.pid}] Connected to MongoDB successfully.`);
      break;
    } catch {
      console.error(`[SWADHYAYI] [pid=${process.pid}] MongoDB connection failed. Retrying in 5s...`);
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }
};

const startWorker = async () => {
  try {
    CodeExecutor.validateConfig();

    const app = createApp();
    // Listen immediately so /api/health & /api/ready respond while MongoDB connects in background
    const server = app.listen(config.port, config.host, 4096, () => {
      console.log(
        `[SWADHYAYI] [pid=${process.pid}] Running in ${config.env} mode on http://${config.host}:${config.port} (codeExec=${CodeExecutor.getProvider()})`
      );
    });
    server.keepAliveTimeout = 70_000;
    server.headersTimeout = 75_000;

    // Connect to MongoDB in the background (with retry)
    void connectWithRetry();

    const shutdown = async (signal: string) => {
      console.log(`[SWADHYAYI] [pid=${process.pid}] ${signal} received. Shutting down gracefully...`);
      const forceTimer = setTimeout(() => {
        console.error(`[SWADHYAYI] [pid=${process.pid}] Graceful shutdown timed out (25s). Exiting.`);
        process.exit(1);
      }, 25_000);
      forceTimer.unref();

      server.close(async () => {
        try {
          await closeRateLimitRedis();
          if (mongoose.connection.readyState !== 0) {
            await mongoose.connection.close();
          }
          clearTimeout(forceTimer);
          process.exit(0);
        } catch {
          clearTimeout(forceTimer);
          process.exit(1);
        }
      });
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (err) {
    console.error(`[SWADHYAYI] [pid=${process.pid}] Fatal worker startup error:`, err);
    process.exit(1);
  }
};

if (workerCount > 1 && cluster.isPrimary) {
  if (config.env === 'production' && !process.env.REDIS_URL) {
    console.error(
      '[SWADHYAYI] FATAL: WEB_CONCURRENCY > 1 in production requires REDIS_URL so rate limits are shared across workers.'
    );
    process.exit(1);
  }

  // Windows does not default to round-robin scheduling; set explicitly for even load distribution.
  cluster.schedulingPolicy = cluster.SCHED_RR;
  console.log(`[SWADHYAYI] Primary [pid=${process.pid}] starting ${workerCount} workers (SCHED_RR)...`);

  let shuttingDown = false;
  let crashCount = 0;

  for (let i = 0; i < workerCount; i++) {
    cluster.fork();
  }

  cluster.on('exit', (worker, code, signal) => {
    if (shuttingDown) return;
    crashCount += 1;
    const backoffMs = Math.min(500 * crashCount, 5000);
    console.warn(
      `[SWADHYAYI] Worker pid=${worker.process.pid} exited (code=${code}, signal=${signal}). Respawning in ${backoffMs}ms...`
    );
    setTimeout(() => {
      if (!shuttingDown) cluster.fork();
    }, backoffMs);
  });

  const shutdownPrimary = (signal: string) => {
    shuttingDown = true;
    console.log(`[SWADHYAYI] Primary ${signal} received. Stopping workers...`);
    for (const id in cluster.workers) {
      cluster.workers[id]?.kill(signal);
    }
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on('SIGTERM', () => shutdownPrimary('SIGTERM'));
  process.on('SIGINT', () => shutdownPrimary('SIGINT'));
} else {
  startWorker();
}
