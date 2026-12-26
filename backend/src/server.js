import 'dotenv/config';
import app, { shouldServeFrontend } from './app.js';
import {
  ensureDatabaseInitialized,
  checkpointAndCloseDatabase,
} from './config/database.js';

const PORT = Number(process.env.PORT) || 5000;
const HOST = process.env.HOST || '0.0.0.0';

await ensureDatabaseInitialized();

const server = app.listen(PORT, HOST, () => {
  console.log(
    `AUREXA MVC Backend & SQLite DB listening on http://${HOST}:${PORT}${
      shouldServeFrontend ? ' (serving unified frontend SPA)' : ''
    }`
  );
});

function handleGracefulShutdown(signal) {
  console.log(`[AUREXA] Received ${signal} — closing HTTP server and database client...`);
  const forceExitTimer = setTimeout(async () => {
    await checkpointAndCloseDatabase();
    process.exit(0);
  }, 5000);
  forceExitTimer.unref?.();

  server.close(async () => {
    await checkpointAndCloseDatabase();
    process.exit(0);
  });
}

process.on('SIGTERM', () => handleGracefulShutdown('SIGTERM'));
process.on('SIGINT', () => handleGracefulShutdown('SIGINT'));
