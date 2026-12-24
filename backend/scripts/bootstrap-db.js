const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

if (process.env.DB_AUTO_SETUP !== 'true') {
  process.exit(0);
}

if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL before initializing PostgreSQL.');
const { Pool } = require('pg');
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : undefined
});
const lockId = 1667450965;

function readSql(relativePath) {
  return fs.readFileSync(path.resolve(__dirname, '..', '..', relativePath), 'utf8')
    .replace(/^\s*BEGIN\s*;\s*$/gim, '')
    .replace(/^\s*COMMIT\s*;\s*$/gim, '');
}

async function bootstrap() {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [lockId]);
    await client.query(readSql('database/schema.sql'));

    if (process.env.DB_SEED_CATALOG !== 'false') await client.query(readSql('database/seed.sql'));
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

bootstrap().catch((error) => {
  console.error('Animal Care database initialization failed:', error.message);
  process.exitCode = 1;
});
