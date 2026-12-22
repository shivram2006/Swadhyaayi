const path = require('path');
const port = Number(process.argv[2] || 5055);
process.env.NODE_ENV = 'development';
process.env.LOAD_TEST = process.argv[3] === 'on' ? 'true' : 'false';
process.env.REDIS_URL = '';
const { createApp } = require(path.resolve(__dirname, '../../server/dist/app'));
createApp().listen(port, '127.0.0.1', () => {
  console.log(`PHASE5G_SERVER_READY port=${port} loadTest=${process.env.LOAD_TEST}`);
});
