/**
 * src/index.js
 *
 * Entry point for the Samta backend server.
 * Starts the Express HTTP server on the configured port.
 *
 * Run: node src/index.js  (or: npm run dev)
 */

require('dotenv').config();
const app = require('./app');
const config = require('./config');

const server = app.listen(config.port, () => {
  console.log(`
  ┌─────────────────────────────────────────┐
  │   Samta Backend running                 │
  │   Port    : ${config.port}                       │
  │   Env     : ${config.nodeEnv.padEnd(11)}              │
  │   Health  : http://localhost:${config.port}/api/health │
  └─────────────────────────────────────────┘
  `);
});

// Graceful shutdown on SIGTERM (e.g. Docker stop, Render deploy)
process.on('SIGTERM', () => {
  console.log('SIGTERM received. Shutting down gracefully...');
  server.close(() => {
    console.log('HTTP server closed.');
    process.exit(0);
  });
});

module.exports = server; // Exported for Supertest integration tests
