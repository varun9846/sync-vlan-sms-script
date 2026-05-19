require('dotenv').config();
const mysql = require('mysql2');
const { Pool } = require('pg');
const cuid = require('cuid');
const pino = require('pino');

const logger = pino({ level: 'info' });

// ===================== CONFIG =====================
const BATCH_SIZE = 15000;
const START_DATE = '2024-01-01';

const mysqlConfig = {
  host: process.env.MYSQL_HOST,
  user: process.env.MYSQL_USER,
  password: process.env.MYSQL_PASSWORD,
  database: process.env.MYSQL_DB,
  timezone: 'Z',
};

const pgPool = new Pool({
  host: process.env.PG_HOST,
  user: process.env.PG_USER,
  password: process.env.PG_PASSWORD,
  database: process.env.PG_DB,
  port: 5432,
  max: 10,
});

// ===================== MAIN FUNCTION =====================
async function syncVlanSMS() {
  const mysqlConn = mysql.createConnection(mysqlConfig);
  let processed = 0;
  let startTime = Date.now();

  try {
    logger.info('Starting VLAN_SMS sync with CUID as ID...');

    const lastSyncResult = await pgPool.query(
      'SELECT MAX("createdAt") as last_sync FROM vlan_sms'
    );
    const lastSync = lastSyncResult.rows[0]?.last_sync 
      ? `'${lastSyncResult.rows[0].last_sync}'` 
      : `'${START_DATE}'`;

    const query = `
      SELECT 
        v.ID as vlan_id,
        v.vlan_id,
        s.phone_number,
        s.message,
        s.createdAt,
        s.updatedAt
      FROM vlan v
      JOIN sent_SMS s ON v.message_id = s.ID
      WHERE s.createdAt > ${lastSync}
      ORDER BY s.createdAt ASC
    `;

    const stream = mysqlConn.query(query).stream();
    let batch = [];

    for await (const row of stream) {
      batch.push([
        cuid(),                    // ← CUID as Primary Key (id)
        row.vlan_id,
        row.phone_number,
        row.message,
        row.createdAt,
        row.updatedAt
      ]);

      if (batch.length >= BATCH_SIZE) {
        await insertBatch(batch);
        processed += batch.length;
        logger.info(`Processed: ${processed} rows`);
        batch = [];
      }
    }

    if (batch.length > 0) {
      await insertBatch(batch);
      processed += batch.length;
    }

    const duration = (Date.now() - startTime) / 1000;
    logger.info(`✅ Sync completed! Total rows: ${processed} | Time: ${duration}s`);

  } catch (error) {
    logger.error(error, 'Sync failed');
    throw error;
  } finally {
    mysqlConn.end();
    await pgPool.end();
  }
}

// ===================== BATCH INSERT =====================
async function insertBatch(batch) {
  const client = await pgPool.connect();
  try {
    await client.query('BEGIN');

    const query = `
      INSERT INTO vlan_sms (id, vlan_id, phone_number, message, "createdAt", "updatedAt")
      VALUES ${batch.map((_, i) => 
        `($${i*6 + 1}, $${i*6 + 2}, $${i*6 + 3}, $${i*6 + 4}, $${i*6 + 5}, $${i*6 + 6})`
      ).join(',')}
      ON CONFLICT (id) DO NOTHING`;

    const flatValues = batch.flat();

    await client.query(query, flatValues);
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

// Run the script
syncVlanSMS().catch(console.error);