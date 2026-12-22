const path = require('path');
const mongoose = require('mongoose');
const { createApp } = require(path.resolve(__dirname, '../server/dist/app'));

const MONGO_URI = 'mongodb://127.0.0.1:27017/swadhyayi';
const PORT = Number(process.env.LOCAL_API_PORT || 5000);
process.env.NODE_ENV = 'development';
process.env.MONGO_URI = MONGO_URI;
process.env.REDIS_URL = 'redis://127.0.0.1:6379';
process.env.LOAD_TEST = process.env.LOAD_TEST || 'false';
process.env.CLIENT_URL = 'http://127.0.0.1:3000';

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
