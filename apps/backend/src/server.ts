
import app from './app.js';

import { env } from './config/env.js';

import {
  closeDatabasePool,
  testDatabaseConnection,
} from './database/pool.js';

// ============================================
// SERVER CONFIGURATION
// ============================================

const HOST = '0.0.0.0';

const SHUTDOWN_TIMEOUT_MS = 10000;

let isShuttingDown = false;

// ============================================
// START SERVER
// ============================================

const server = app.listen(
  env.PORT,

  HOST,

  () => {
    console.log(
      `[GreenChargeUK] API running on ${HOST}:${env.PORT}`,
    );

    console.log(
      `[GreenChargeUK] Environment: ${env.NODE_ENV}`,
    );
  },
);

// ============================================
// DATABASE CONNECTION CHECK
// ============================================

async function checkDatabase():
  Promise<void> {
  try {
    await testDatabaseConnection();

    console.log(
      '[GreenChargeUK] PostgreSQL connection established.',
    );
  } catch {
    console.error(
      '[GreenChargeUK] PostgreSQL connection unavailable.',
    );
  }
}

void checkDatabase();

// ============================================
// GRACEFUL SHUTDOWN
// ============================================

async function shutdown(
  signal: string,

  exitCode = 0,
): Promise<void> {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;

  console.log(
    `[GreenChargeUK] Shutdown initiated: ${signal}`,
  );

  const forceShutdown = setTimeout(
    () => {
      console.error(
        '[GreenChargeUK] Shutdown timeout exceeded.',
      );

      process.exit(1);
    },

    SHUTDOWN_TIMEOUT_MS,
  );

  forceShutdown.unref();

  try {
    await new Promise<void>(
      (resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);

            return;
          }

          resolve();
        });

        server.closeIdleConnections();
      },
    );

    console.log(
      '[GreenChargeUK] HTTP server closed.',
    );

    await closeDatabasePool();

    console.log(
      '[GreenChargeUK] PostgreSQL pool closed.',
    );

    process.exitCode = exitCode;

    console.log(
      '[GreenChargeUK] Shutdown completed.',
    );
  } catch {
    console.error(
      '[GreenChargeUK] Graceful shutdown failed.',
    );

    process.exitCode = 1;
  } finally {
    clearTimeout(forceShutdown);
  }
}

// ============================================
// PROCESS SIGNALS
// ============================================

process.once(
  'SIGINT',

  () => {
    void shutdown('SIGINT');
  },
);

process.once(
  'SIGTERM',

  () => {
    void shutdown('SIGTERM');
  },
);

// ============================================
// SERVER ERROR HANDLING
// ============================================

server.on(
  'error',

  (error: Error) => {
    console.error(
      '[GreenChargeUK] HTTP server error:',

      error.name,
    );

    void shutdown(
      'SERVER_ERROR',

      1,
    );
  },
);
