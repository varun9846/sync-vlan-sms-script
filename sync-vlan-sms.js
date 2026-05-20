require('dotenv').config();
const mysql = require('mysql2');
const { Pool } = require('pg');
const pino = require('pino');

const logger = pino({ 
  level: process.env.LOG_LEVEL || 'info',
  // Add timestamp and make it easy to grep for monitoring/alerting
  timestamp: pino.stdTimeFunctions.isoTime 
});

// ===================== CONFIG =====================
const BATCH_SIZE = parseInt(process.env.BATCH_SIZE || '5000', 10);
const START_DATE = process.env.START_DATE || '2024-01-01';

const mysqlConfig = {
  host: process.env.MYSQL_HOST,
  user: process.env.MYSQL_USER,
  password: process.env.MYSQL_PASSWORD,
  database: process.env.MYSQL_DATABASE || process.env.MYSQL_DB,
  timezone: 'Z',
  // Good defaults for long-running sync
  connectTimeout: 60000,
  acquireTimeout: 60000,
};

const pgPool = new Pool({
  host: process.env.PG_HOST,
  user: process.env.PG_USER,
  password: process.env.PG_PASSWORD,
  database: process.env.PG_DATABASE || process.env.PG_DB,
  port: parseInt(process.env.PG_PORT || '5432', 10),
  max: 10,
  idleTimeoutMillis: 30000,
});

// ===================== GLOBAL ERROR HANDLERS (for #4, #6) =====================
process.on('unhandledRejection', (reason, promise) => {
  logger.error({ reason, promise }, '💥 UNHANDLED REJECTION - Script is failing. Exiting with code 1.');
  process.exit(1);
});

process.on('uncaughtException', (err) => {
  logger.error({ err: err.message, stack: err.stack }, '💥 UNCAUGHT EXCEPTION - Script is failing. Exiting with code 1.');
  process.exit(1);
});

// ===================== HELPERS =====================
function testMySQLConnection(conn) {
  return new Promise((resolve, reject) => {
    conn.query('SELECT 1 as ok', (err, results) => {
      if (err) return reject(new Error(`MySQL connection test failed: ${err.message}. Check if MySQL server is up, network, or credentials.`));
      resolve(results);
    });
  });
}

async function testPGConnection(pool) {
  try {
    await pool.query('SELECT 1 as ok');
  } catch (err) {
    throw new Error(`PostgreSQL connection test failed: ${err.message}. Check if PostgreSQL server is up, network, credentials, or database exists.`);
  }
}

async function checkForSchemaChanges(mysqlConn, pgPool) {
  logger.info('🔍 Running schema drift check (new columns detection)...');

  return new Promise((resolve) => {
    // Check MySQL source tables for columns
    mysqlConn.query('SHOW COLUMNS FROM sent_SMS', (err, smsColumns) => {
      if (err) {
        logger.warn({ error: err.message }, 'Could not inspect sent_SMS columns for schema check');
        return resolve();
      }
      mysqlConn.query('SHOW COLUMNS FROM vlan', (err2, vlanColumns) => {
        if (err2) {
          logger.warn({ error: err2.message }, 'Could not inspect vlan columns for schema check');
          return resolve();
        }

        const mysqlColNames = [
          ...(smsColumns || []).map(c => c.Field),
          ...(vlanColumns || []).map(c => c.Field)
        ];

        // Our currently synced/expected columns (update this list if you add more fields to SELECT)
        const expectedSyncedCols = ['ID', 'vlan_id', 'message_id', 'phone_number', 'message', 'createdAt', 'updatedAt'];

        // Check PG target table
        pgPool.query(
          `SELECT column_name FROM information_schema.columns 
           WHERE table_name = 'vlan_sms' 
           ORDER BY ordinal_position`,
          (pgErr, pgResult) => {
            if (pgErr) {
              logger.warn({ error: pgErr.message }, 'Could not inspect PostgreSQL vlan_sms columns');
              return resolve();
            }

            const pgColNames = (pgResult.rows || []).map(r => r.column_name);

            // Find columns present in MySQL source but NOT in our expected list and NOT yet in PG target
            // This notifies about potential new columns added to LIVE MySQL
            const newColumnsInMySQL = mysqlColNames.filter(col => 
              !expectedSyncedCols.includes(col) && 
              !pgColNames.some(pgCol => pgCol.toLowerCase() === col.toLowerCase())
            );

            if (newColumnsInMySQL.length > 0) {
              logger.warn({
                newColumns: newColumnsInMySQL,
                message: '⚠️ SCHEMA DRIFT DETECTED on LIVE MySQL'
              }, 
`NEW COLUMN(S) DETECTED IN MySQL SOURCE TABLES: ${newColumnsInMySQL.join(', ')}

The current sync script does NOT include these new column(s) in the data transfer.
PostgreSQL target table also does not have matching column(s) yet.

RECOMMENDED ACTIONS:
1. Review the new column(s) in MySQL (sent_SMS / vlan tables).
2. Decide if they should be synced.
3. If yes: 
   - Add column(s) to PostgreSQL vlan_sms table
   - Update the SELECT query + batch insert in this script
   - Update expectedSyncedCols list above
4. Re-deploy the script.

Current sync will CONTINUE using only the existing mapped fields (no data loss for old columns).`);
            } else {
              logger.info('✅ Schema check passed. No new unexpected columns detected in MySQL source.');
            }
            resolve();
          }
        );
      });
    });
  });
}

async function insertBatch(batch, batchNumber) {
  const client = await pgPool.connect();
  try {
    await client.query('BEGIN');

    const placeholders = batch.map((_, i) => 
      `($${i*6 + 1}, $${i*6 + 2}, $${i*6 + 3}, $${i*6 + 4}, $${i*6 + 5}, $${i*6 + 6})`
    ).join(',');

    const query = `
      INSERT INTO vlan_sms (id, vlan_id, phone_number, message, "createdAt", "updatedAt")
      VALUES ${placeholders}
      ON CONFLICT (id) DO NOTHING
    `;

    const flatValues = batch.flat();
    const result = await client.query(query, flatValues);

    await client.query('COMMIT');

    const inserted = result.rowCount || 0;
    return inserted;
  } catch (e) {
    await client.query('ROLLBACK');
    logger.error({
      batchNumber,
      batchSize: batch.length,
      error: e.message,
      // You can add first few createdAt for debugging if needed (avoid logging full PII in prod)
    }, `❌ BATCH #${batchNumber} INSERT FAILED - Transaction rolled back. These records will be retried on next run.`);
    throw e;
  } finally {
    client.release();
  }
}

// ===================== MAIN SYNC FUNCTION =====================
async function syncVlanSMS() {
  const mysqlConn = mysql.createConnection(mysqlConfig);
  let fetchedCount = 0;
  let insertedCount = 0;
  let batchNumber = 0;
  const startTime = Date.now();

  try {
    logger.info('🚀 Starting VLAN_SMS incremental sync (robust version with error handling, idempotency & progress tracking)');

    // 1. Test connections early (covers DB down scenarios)
    await testMySQLConnection(mysqlConn);
    await testPGConnection(pgPool);
    logger.info('✅ Database connections healthy (MySQL + PostgreSQL)');

    // 2. Schema drift check (notifies about new columns in LIVE MySQL)
    await checkForSchemaChanges(mysqlConn, pgPool);

    // 3. Determine high-water mark (last successful sync point)
    // Using MAX(createdAt) works perfectly with partial batch commits because
    // successful batches are already persisted in PostgreSQL.
    const lastSyncResult = await pgPool.query(
      'SELECT MAX("createdAt") as last_sync FROM vlan_sms'
    );
    let lastSync = lastSyncResult.rows[0]?.last_sync || START_DATE;

    // Format for MySQL DATETIME comparison (safe interpolation for controlled date value)
    const lastSyncStr = lastSync instanceof Date 
      ? lastSync.toISOString().replace('T', ' ').substring(0, 23) 
      : lastSync;

    logger.info({ lastSync: lastSyncStr, batchSize: BATCH_SIZE }, 'High-water mark determined. Fetching records newer than this from MySQL...');

    // 4. Build query (using stable source ID for idempotency - critical fix)
    const query = `
      SELECT 
        v.ID as id,                    -- Stable ID from MySQL (reused in PG for ON CONFLICT dedup)
        v.vlan_id,
        s.phone_number,
        s.message,
        s.createdAt,
        s.updatedAt
      FROM vlan v
      JOIN sent_SMS s ON v.message_id = s.ID
      WHERE s.createdAt > '${lastSyncStr}'
      ORDER BY s.createdAt ASC
    `;

    // 5. Stream from MySQL (memory efficient for millions of rows)
    const stream = mysqlConn.query(query).stream();
    let batch = [];

    for await (const row of stream) {
      fetchedCount++;

      // Use source ID (v.ID) as PG id → makes sync idempotent across retries/reruns
      batch.push([
        row.id,
        row.vlan_id,
        row.phone_number,
        row.message,
        row.createdAt,
        row.updatedAt
      ]);

      if (batch.length >= BATCH_SIZE) {
        batchNumber++;
        const insertedInBatch = await insertBatch(batch, batchNumber);
        insertedCount += insertedInBatch;

        if (batchNumber % 5 === 0 || batchNumber === 1) {
          logger.info(`📦 Progress: Batch #${batchNumber} | Fetched so far: ${fetchedCount} | Inserted new: ${insertedCount}`);
        }
        batch = [];
      }
    }

    // Final partial batch
    if (batch.length > 0) {
      batchNumber++;
      const insertedInBatch = await insertBatch(batch, batchNumber);
      insertedCount += insertedInBatch;
      logger.info(`📦 Final batch #${batchNumber} completed`);
    }

    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    const skipped = fetchedCount - insertedCount;

    logger.info({
      fetchedFromMySQL: fetchedCount,
      newRecordsInserted: insertedCount,
      duplicatesSkipped: skipped,
      batchesProcessed: batchNumber,
      durationSeconds: duration,
      lastSyncedUpTo: lastSyncStr
    }, `✅ SYNC COMPLETED SUCCESSFULLY

═══════════════════════════════════════════════════════════════
SUMMARY
═══════════════════════════════════════════════════════════════
• Records fetched from LIVE MySQL     : ${fetchedCount}
• New records pushed to PostgreSQL    : ${insertedCount}
• Duplicates skipped (idempotent)     : ${skipped}
• Batches processed                   : ${batchNumber}
• Time taken                          : ${duration} seconds
• High-water mark (next run starts after): ${lastSyncStr}
═══════════════════════════════════════════════════════════════

All matching records in the current time window have been processed.
Thanks to stable IDs + ON CONFLICT, re-runs are safe and efficient.
Partial failures in previous runs are automatically caught up on retry.
`);

  } catch (error) {
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    logger.error({
      error: error.message,
      stack: error.stack,
      fetchedSoFar: fetchedCount,
      insertedSoFar: insertedCount,
      batchesCompleted: batchNumber,
      durationSoFar: duration
    }, `❌ SYNC SCRIPT FAILED

═══════════════════════════════════════════════════════════════
FAILURE DETAILS
═══════════════════════════════════════════════════════════════
• Records successfully fetched before failure : ${fetchedCount}
• Records successfully inserted before failure: ${insertedCount}
• Batches successfully committed              : ${batchNumber}
• Time elapsed before failure                 : ${duration}s

POSSIBLE CAUSES (check logs above for exact error):
- MySQL server timeout / connection lost / credentials issue
- PostgreSQL server timeout / connection lost / disk full / constraint violation
- Transaction failure in a batch (rolled back automatically)
- Schema mismatch (new column or type change)
- Network issue between this server and DB servers

ACTIONS:
- The script exited with code 1 (scheduler should detect failure)
- All successfully committed batches are SAFE in PostgreSQL
- On next scheduled run, the script will automatically resume from
  the last successful high-water mark (no data duplication, minimal reprocessing)
- If data was purged from MySQL (older than ~3 months) during the failure
  window, those specific records may be permanently lost from source.
- Monitor logs for "SCHEMA DRIFT" or connection errors.
═══════════════════════════════════════════════════════════════
`);

    throw error; // Will trigger unhandled + exit(1)
  } finally {
    mysqlConn.end();
    await pgPool.end();
    logger.info('Connections closed.');
  }
}

// ===================== RUN =====================
syncVlanSMS().catch((err) => {
  // Final safety net
  logger.error({ err: err.message }, 'Script terminated due to error (see detailed logs above).');
  process.exit(1);
});
