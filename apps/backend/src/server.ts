
import app from './app.js';
import { env } from './config/env.js';

const server = app.listen(env.PORT, '0.0.0.0', () => {
  console.log('----------------------------------------');
  console.log('GreenCharge UK API');
  console.log(`Environment: ${env.NODE_ENV}`);
  console.log(`Port: ${env.PORT}`);
  console.log(`Timezone: ${env.APP_TIMEZONE}`);
  console.log(`API: http://localhost:${env.PORT}/api`);
  console.log(`Health: http://localhost:${env.PORT}/api/health`);
  console.log('----------------------------------------');
});

server.on('error', (error: Error) => {
  console.error('Server startup error:', error.message);
  process.exit(1);
});

let isShuttingDown = false;

const shutdown = (signal: string): void => {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;

  console.log(`Received ${signal}. Shutting down server...`);

  const forceShutdown = setTimeout(() => {
    console.error('Graceful shutdown timed out.');
    process.exit(1);
  }, 10000);

  forceShutdown.unref();

  server.close((error) => {
    clearTimeout(forceShutdown);

    if (error) {
      console.error('Server shutdown error:', error.message);
      process.exit(1);
    }

    console.log('Server closed successfully.');
    process.exit(0);
  });
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
