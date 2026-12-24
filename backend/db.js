const { Pool, types } = require('pg');

// A birth date is a calendar date, not midnight reinterpreted in the host time zone.
types.setTypeParser(types.builtins.DATE, value => value);
if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL in backend/.env.');
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : undefined,
  connectionTimeoutMillis: 12000,
  statement_timeout: 15000,
  idle_in_transaction_session_timeout: 20000
});
pool.on('error', error => console.error('PostgreSQL idle connection:', error.code));

async function transaction(work) {
  const client = await pool.connect();
  let discard = false;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch { discard = true; }
    throw error;
  } finally {
    client.release(discard);
  }
}

module.exports = { pool, transaction };
