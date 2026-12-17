import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { ensureSeedDataIfEmpty } from './seeds/seedDatabase.js';

async function startServer() {
  const dbStatus = await connectDatabase();
  console.log(`[DB] Connected (${dbStatus.mode})`);

  await ensureSeedDataIfEmpty();

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`[API] IPL Auction Arena listening on http://localhost:${env.port}`);
  });

  const shutdown = async (signal) => {
    console.log(`[API] Received ${signal}, shutting down...`);
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((err) => {
  console.error('[API] Failed to start server:', err);
  process.exit(1);
});
