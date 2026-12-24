const cluster = require('cluster');
const path = require('path');
const { MongoMemoryServer } = require('mongodb-memory-server');

/**
 * Docker-free local benchmark server:
 * Starts a temporary in-memory MongoDB, seeds a tiny synthetic dataset,
 * and launches 4 clustered Express workers on 127.0.0.1:5058.
 * Explicitly sets MONGO_URI to the temp DB so .env / Atlas is NEVER touched.
 */
const PORT = Number(process.env.BENCH_PORT || 5058);
const WORKERS = Math.max(1, Number(process.env.WEB_CONCURRENCY || 4));
const LOAD_TEST = process.env.LOAD_TEST === 'false' ? 'false' : 'true';

async function seedMinimalData(mongoUri) {
  const mongoose = require('mongoose');
  await mongoose.connect(mongoUri);
  const { Institution } = require(path.resolve(__dirname, '../../server/dist/modules/tenant/tenant.model'));
  const { User } = require(path.resolve(__dirname, '../../server/dist/modules/user/user.model'));
  const { QuestionCoding } = require(path.resolve(__dirname, '../../server/dist/modules/coding/coding.model'));
  const { hashPassword } = require(path.resolve(__dirname, '../../server/dist/core/utils/password'));

  let inst = await Institution.findOne({ code: 'BENCH-INST' });
  if (!inst) {
    inst = await Institution.create({
      name: 'Benchmark Institute of Technology',
      code: 'BENCH-INST',
      contactEmail: 'admin@bench.local',
      isActive: true,
    });
  }

  let student = await User.findOne({ email: 'bench@bench.local' });
  if (!student) {
    student = await User.create({
      institutionId: inst._id,
      firstName: 'Bench',
      lastName: 'Student',
      email: 'bench@bench.local',
      passwordHash: await hashPassword('BenchPass123!'),
      role: 'STUDENT',
      rollNumber: 'B001',
      course: 'B.Tech CSE',
      semester: 6,
      section: 'A',
      isSubscribed: true,
      isActive: true,
    });
  }

  const existingQ = await QuestionCoding.countDocuments({ institutionId: inst._id });
  if (existingQ === 0) {
    const docs = Array.from({ length: 20 }, (_, i) => ({
      institutionId: inst._id,
      title: `Bench Problem ${i + 1}`,
      slug: `bench-problem-${i + 1}`,
      difficulty: i % 3 === 0 ? 'EASY' : i % 3 === 1 ? 'MEDIUM' : 'HARD',
      category: 'DSA',
      description: 'Sample benchmark problem statement.',
      topics: ['Arrays'],
      patterns: ['Two Pointers'],
      sampleTestCases: [{ input: '1', output: '1' }],
      hiddenTestCases: [{ input: '2', expectedOutput: '2' }],
      isGlobal: true,
      status: 'PUBLISHED',
      timeLimitMs: 2000,
    }));
    await QuestionCoding.insertMany(docs);
  }

  await mongoose.disconnect();
  return { email: 'bench@bench.local', password: 'BenchPass123!' };
}

async function main() {
  if (cluster.isPrimary) {
    const mongod = await MongoMemoryServer.create({ instance: { ip: '127.0.0.1' } });
    const mongoUri = mongod.getUri('swadhyayi_bench');
    const creds = await seedMinimalData(mongoUri);

    const workerEnv = {
      ...process.env,
      NODE_ENV: 'development',
      MONGO_URI: mongoUri,
      REDIS_URL: '',
      LOAD_TEST,
      REQUEST_LOG: 'off',
      PORT: String(PORT),
      HOST: '127.0.0.1',
      JWT_ACCESS_SECRET: 'bench_local_access_secret_32_chars_min',
      JWT_REFRESH_SECRET: 'bench_local_refresh_secret_32_chars_min',
    };

    cluster.schedulingPolicy = cluster.SCHED_RR;
    const workers = [];
    for (let i = 0; i < WORKERS; i++) {
      workers.push(cluster.fork(workerEnv));
    }

    // Print readiness after a brief moment once workers bind
    setTimeout(() => {
      console.log(
        `LOCAL_BENCH_READY port=${PORT} workers=${WORKERS} loadTest=${LOAD_TEST} mongoUri=${mongoUri} email=${creds.email}`
      );
    }, 2000);

    const cleanup = async () => {
      for (const w of workers) {
        try {
          w.kill('SIGTERM');
        } catch {}
      }
      await mongod.stop();
      process.exit(0);
    };
    process.on('SIGTERM', cleanup);
    process.on('SIGINT', cleanup);
  } else {
    const mongoose = require('mongoose');
    mongoose.set('bufferCommands', false);
    await mongoose.connect(process.env.MONGO_URI, {
      maxPoolSize: 15,
      minPoolSize: 2,
      serverSelectionTimeoutMS: 5000,
    });
    const { createApp } = require(path.resolve(__dirname, '../../server/dist/app.js'));
    const srv = createApp().listen(Number(process.env.PORT), '127.0.0.1', 4096);
    srv.keepAliveTimeout = 70000;
    srv.headersTimeout = 75000;
  }
}

main().catch((err) => {
  console.error('LOCAL_BENCH_ERROR:', err);
  process.exit(1);
});
