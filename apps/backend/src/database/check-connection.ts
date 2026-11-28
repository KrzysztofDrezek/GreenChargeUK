
import {
  getPool,
  testDatabaseConnection,
  closeDatabasePool,
} from './pool.js';

interface DatabaseInformation {
  database_name: string;
  database_version: string;
  server_time: Date;
  ssl_enabled: boolean;
}

async function main(): Promise<void> {
  console.log('----------------------------------------');
  console.log('GreenCharge UK - Database Diagnostics');
  console.log('----------------------------------------');

  try {
    const connected = await testDatabaseConnection();

    if (!connected) {
      process.exitCode = 1;
      return;
    }

    const result =
      await getPool().query<DatabaseInformation>(`
        SELECT
          current_database() AS database_name,
          version() AS database_version,
          NOW() AS server_time,
          COALESCE(
            (
              SELECT ssl
              FROM pg_stat_ssl
              WHERE pid = pg_backend_pid()
            ),
            false
          ) AS ssl_enabled
      `);

    const database = result.rows[0];

    if (!database) {
      throw new Error(
        'Database diagnostics returned no results.',
      );
    }

    console.log(`Database: ${database.database_name}`);
    console.log(`Version: ${database.database_version}`);
    console.log(
      `Server time: ${database.server_time.toISOString()}`,
    );
    console.log(
      `SSL enabled: ${database.ssl_enabled}`,
    );

    if (!database.ssl_enabled) {
      throw new Error(
        'Database connection is not encrypted.',
      );
    }

    console.log('----------------------------------------');
    console.log('DATABASE CONNECTION: PASS');
    console.log('----------------------------------------');
  } catch (error: unknown) {
    const message =
      error instanceof Error
        ? error.message
        : 'Unknown database error';

    console.error('Database diagnostics failed:', message);

    process.exitCode = 1;
  } finally {
    await closeDatabasePool();
  }
}

main().catch(() => {
  console.error('Database diagnostics terminated unexpectedly.');
  process.exitCode = 1;
});
