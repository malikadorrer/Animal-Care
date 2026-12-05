const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

if (process.env.DB_AUTO_SETUP !== 'true') {
  process.exit(0);
}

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
  let locked = false;

  try {
    await client.query('SELECT pg_advisory_lock($1)', [lockId]);
    locked = true;
    await client.query('BEGIN');
    await client.query(readSql('database/schema.sql'));

    const catalog = await client.query('SELECT count(*)::int AS count FROM products');
    if (catalog.rows[0].count === 0) {
      await client.query(readSql('database/seed.sql'));
      console.log('Animal Care database initialized with the starter catalog.');
    } else {
      console.log('Animal Care database schema is ready; existing catalog data was preserved.');
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    if (locked) await client.query('SELECT pg_advisory_unlock($1)', [lockId]).catch(() => {});
    client.release();
    await pool.end();
  }
}

bootstrap().catch((error) => {
  console.error('Animal Care database initialization failed:', error.message);
  process.exitCode = 1;
});
