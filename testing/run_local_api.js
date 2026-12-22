const path = require('path');

const MONGO_URI = 'mongodb://127.0.0.1:27017/swadhyayi';
const PORT = Number(process.env.LOCAL_API_PORT || 5000);
process.env.NODE_ENV = 'development';
process.env.MONGO_URI = MONGO_URI;
// NOTE: Setting REDIS_URL crashes startup due to BUG-AUD-19 (sync loadIncrementScript before async Redis connect).
// Audit harness leaves REDIS_URL empty so remaining DB/E2E/ZAP/k6 phases can execute without modifying src.
process.env.REDIS_URL = '';
process.env.LOAD_TEST = process.env.LOAD_TEST || 'false';
process.env.CLIENT_URL = 'http://localhost:3000';

const mongoose = require('mongoose');
const { createApp } = require(path.resolve(__dirname, '../server/dist/app'));

(async () => {
  await mongoose.connect(MONGO_URI, {
    maxPoolSize: 50,
    minPoolSize: 5,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
  });
  console.log(`LOCAL_API_DB_CONNECTED=${MONGO_URI}`);
  const app = createApp();
  app.listen(PORT, '127.0.0.1', () => {
    console.log(`LOCAL_API_LISTENING=http://127.0.0.1:${PORT} LOAD_TEST=${process.env.LOAD_TEST}`);
  });
})().catch((e) => {
  console.error('LOCAL_API_FATAL:', e.message);
  process.exit(1);
});
