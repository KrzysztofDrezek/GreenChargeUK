
import pg from 'pg';
import { readFileSync } from 'node:fs';
import { rootCertificates } from 'node:tls';

import { env } from '../config/env.js';

const { Pool } = pg;

let pool: pg.Pool | undefined;

function loadDatabaseCertificate(): string {
  const certificatePath = new URL(
    '../../certs/supabase-ca.crt',
    import.meta.url,
  );

  try {
    return readFileSync(
      certificatePath,
      'utf8',
    );
  } catch {
    throw new Error(
      'Supabase CA certificate could not be loaded.',
    );
  }
}

export function getPool(): pg.Pool {
  if (!env.DATABASE_URL) {
    throw new Error(
      'DATABASE_URL is missing from the environment configuration.',
    );
  }

  if (!pool) {
    const certificate = loadDatabaseCertificate();

    const connectionUrl = new URL(env.DATABASE_URL);

    // TLS is configured explicitly below.
    connectionUrl.searchParams.delete('sslmode');
    connectionUrl.searchParams.delete('sslcert');
    connectionUrl.searchParams.delete('sslkey');
    connectionUrl.searchParams.delete('sslrootcert');
    connectionUrl.searchParams.delete('ssl');

    pool = new Pool({
      connectionString: connectionUrl.toString(),

      ssl: {
        ca: [...rootCertificates, certificate],
        rejectUnauthorized: true,
      },

      max: 5,

      idleTimeoutMillis: 30000,

      connectionTimeoutMillis: 10000,

      statement_timeout: 10000,

      application_name: 'GreenChargeUK',
    });

    pool.on('error', (error: Error) => {
      console.error(
        '[Database] Unexpected connection error:',
        error.message,
      );
    });
  }

  return pool;
}

export async function testDatabaseConnection(): Promise<boolean> {
  try {
    await getPool().query('SELECT 1');

    console.log(
      '[Database] PostgreSQL connection successful.',
    );

    return true;
  } catch (error: unknown) {
    const message =
      error instanceof Error
        ? error.message
        : 'Unknown database error';

    console.error(
      '[Database] Connection failed:',
      message,
    );

    return false;
  }
}

export async function closeDatabasePool(): Promise<void> {
  if (!pool) {
    return;
  }

  await pool.end();

  pool = undefined;

  console.log('[Database] Connection pool closed.');
}
