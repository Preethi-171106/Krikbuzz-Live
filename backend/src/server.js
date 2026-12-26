const http = require('http');
const app = require('./app');
const env = require('./config/env');
const { pool, testConnection } = require('./config/db');
const { initializeDatabase } = require('./db/initDb');
const { initWebSocketServer } = require('./websocket/wsServer');
const { DEMO_MATCH_ID, startSimulator, stopSimulator } = require('./services/simulator.service');

const server = http.createServer(app);
const wss = initWebSocketServer(server);

async function startServer() {
  const dbStatus = await testConnection();
  if (dbStatus.connected) {
    console.log(`[DB] PostgreSQL connected (server time: ${dbStatus.timestamp})`);
    await initializeDatabase();
    startSimulator(DEMO_MATCH_ID);
  } else {
    console.warn(`[DB] PostgreSQL connection failed: ${dbStatus.error}`);
  }

  server.listen(env.port, () => {
    console.log(`[API] Server listening on http://localhost:${env.port} (${env.nodeEnv})`);
  });
}

function shutdown(signal) {
  console.log(`\n[SYS] Received ${signal}. Shutting down gracefully...`);
  stopSimulator();
  wss.close(() => {
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startServer();
