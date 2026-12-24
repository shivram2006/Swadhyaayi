const cluster = require('cluster');
const path = require('path');

const port = Number(process.argv[2] || 5059);
const workers = Math.max(1, Number(process.argv[3] || 1));

process.env.NODE_ENV = 'development';
process.env.MONGO_URI = 'mongodb://127.0.0.1:27017/swadhyayi';
process.env.REDIS_URL = '';
process.env.REQUEST_LOG = 'off';

if (workers > 1 && cluster.isPrimary) {
  cluster.schedulingPolicy = cluster.SCHED_RR;
  for (let i = 0; i < workers; i++) cluster.fork();
  process.on('SIGTERM', () => {
    for (const id in cluster.workers) cluster.workers[id]?.kill('SIGTERM');
    process.exit(0);
  });
} else {
  const { createApp } = require(path.resolve(__dirname, '../../server/dist/app.js'));
  const srv = createApp().listen(port, '127.0.0.1', 4096, () => {
    if (!cluster.worker || cluster.worker.id === 1) {
      console.log(`BENCH_SERVER_READY port=${port} workers=${workers}`);
    }
  });
  srv.keepAliveTimeout = 70000;
  srv.headersTimeout = 75000;
}
