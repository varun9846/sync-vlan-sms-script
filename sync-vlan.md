This file is a merged representation of the entire codebase, combined into a single document by Repomix.

# File Summary

## Purpose
This file contains a packed representation of the entire repository's contents.
It is designed to be easily consumable by AI systems for analysis, code review,
or other automated processes.

## File Format
The content is organized as follows:
1. This summary section
2. Repository information
3. Directory structure
4. Repository files (if enabled)
5. Multiple file entries, each consisting of:
  a. A header with the file path (## File: path/to/file)
  b. The full contents of the file in a code block

## Usage Guidelines
- This file should be treated as read-only. Any changes should be made to the
  original repository files, not this packed version.
- When processing this file, use the file path to distinguish
  between different files in the repository.
- Be aware that this file may contain sensitive information. Handle it with
  the same level of security as you would the original repository.

## Notes
- Some files may have been excluded based on .gitignore rules and Repomix's configuration
- Binary files are not included in this packed representation. Please refer to the Repository Structure section for a complete list of file paths, including binary files
- Files matching patterns in .gitignore are excluded
- Files matching default ignore patterns are excluded
- Files are sorted by Git change count (files with more changes are at the bottom)

# Directory Structure
```
package.json
readme.md
setup-mysql.sql
setup-postgres.sql
sync-vlan-sms.js
```

# Files

## File: package.json
````json
{
  "dependencies": {
    "cuid": "^3.0.0",
    "dotenv": "^17.4.2",
    "mysql2": "^3.22.3",
    "pg": "^8.21.0",
    "pino": "^10.3.1"
  },
  "devDependencies": {
    "@types/node": "^25.9.0"
  }
}
````

## File: readme.md
````markdown
# VLAN SMS Sync Project - Local Setup

## Overview

This project syncs data from the `sent_SMS` and `vlan` tables in MySQL into the `vlan_sms` table in PostgreSQL.

## Prerequisites

- MySQL installed and running
- PostgreSQL installed and running
- pgAdmin (optional, for PostgreSQL management)
- Node.js installed
- `npm` available

## Database Setup

### MySQL Setup

1. Open MySQL Command Line or MySQL Workbench.
2. Run the necessary SQL commands to create and prepare the source database.
3. Use the provided `setup-mysql.sql` script if available.

Example:

```sql
CREATE DATABASE IF NOT EXISTS test_db;
USE test_db;
-- Add your table creation and data setup here
```

### PostgreSQL Setup

1. Open pgAdmin.
2. Connect to your PostgreSQL server.
3. Create a database named `target_db` if it does not already exist.
4. Open the Query Tool for `target_db`.
5. Run the SQL script from `setup-postgres.sql`.

## Environment Configuration

Create a `.env` file in the project root with the required database connection values. Example contents:

```env
MYSQL_HOST=localhost
MYSQL_USER=root
MYSQL_PASSWORD=your_password
MYSQL_DATABASE=test_db

PG_HOST=localhost
PG_USER=postgres
PG_PASSWORD=your_password
PG_DATABASE=target_db
PG_PORT=5432
```

> Adjust values to match your local MySQL and PostgreSQL credentials.

## Install Dependencies

Run:

```bash
npm install mysql2 pg dotenv pino
```

If you need TypeScript types for Node.js in a development environment, run:

```bash
npm install --save-dev @types/node
```

## Run the Sync Script

Execute the sync script with:

```bash
node sync-vlan-sms.js
```

## Notes

- The script expects the MySQL tables `sent_SMS` and `vlan` to exist.
- The PostgreSQL target table is `vlan_sms`.
- Use the provided SQL setup scripts to initialize databases if needed.
````

## File: setup-mysql.sql
````sql
DROP TABLE IF EXISTS vlan;
DROP TABLE IF EXISTS sent_SMS;

CREATE TABLE sent_SMS (
    ID VARCHAR(50) PRIMARY KEY,
    phone_number VARCHAR(20),
    message TEXT,
    createdAt DATETIME(3),
    updatedAt DATETIME(3)
);

CREATE TABLE vlan (
    ID VARCHAR(50) PRIMARY KEY,
    vlan_id INT,
    message_id VARCHAR(50),
    createdAt DATETIME(3),
    updatedAt DATETIME(3),
    FOREIGN KEY (message_id) REFERENCES sent_SMS(ID)
);

-- Insert your exact data
INSERT INTO sent_SMS (ID, phone_number, message, createdAt, updatedAt) VALUES
('tz278yq0l03b5n5v1r0p8k2w', '0096898470577', 'Hi there', '2024-12-05 18:22:12.123', '2024-12-05 18:22:12.123'),
('cq6b4m9f10000w8q3x1b6m9k5', '0096898650587', 'Hello there', '2026-05-19 07:45:00.000', '2026-05-19 11:30:15.550'),
('m9b6w1r4k8v0x3n7p2l5q0tz', '0096897123456', 'Good morning', '2026-05-19 11:45:00.000', '2026-05-19 11:45:00.000'),
('f3r8k1p5w0z2x7n4m9l6v0qb', '0096895987654', 'See you later', '2026-05-18 09:15:30.450', '2026-05-19 10:20:12.890');

INSERT INTO vlan (ID, vlan_id, message_id, createdAt, updatedAt) VALUES
('ckz9u1a2b000401l5z4t9bku', 100, 'tz278yq0l03b5n5v1r0p8k2w', '2026-05-19 12:00:00.000', '2026-05-19 12:00:00.000'),
('ckz9u1a2b000501l5h2p7mjd', 100, 'cq6b4m9f10000w8q3x1b6m9k5', '2026-05-19 12:00:05.120', '2026-05-19 12:00:05.120'),
('ckz9u1a2b000601l5r8x1nsa', 200, 'm9b6w1r4k8v0x3n7p2l5q0tz', '2026-05-19 12:01:10.450', '2026-05-19 12:01:10.450'),
('ckz9u1a2b000701l5c5w3gfe', 300, 'f3r8k1p5w0z2x7n4m9l6v0qb', '2026-05-19 12:02:15.890', '2026-05-19 12:02:15.890');

SELECT '✅ Setup Completed Successfully!' as status;
SELECT COUNT(*) as sent_sms_rows FROM sent_SMS;
SELECT COUNT(*) as vlan_rows FROM vlan;
````

## File: setup-postgres.sql
````sql
-- Drop old table
DROP TABLE IF EXISTS vlan_sms;

-- Create table with CUID as Primary Key
CREATE TABLE vlan_sms (
    id VARCHAR(25) PRIMARY KEY,           -- ← CUID as Primary Key
    vlan_id INTEGER,
    phone_number VARCHAR(20),
    message TEXT,
    "createdAt" TIMESTAMPTZ,
    "updatedAt" TIMESTAMPTZ,
    synced_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_vlan_sms_vlan_id ON vlan_sms(vlan_id);
CREATE INDEX idx_vlan_sms_createdat ON vlan_sms("createdAt");

SELECT '✅ Table vlan_sms created with CUID as Primary Key' as status;
````

## File: sync-vlan-sms.js
````javascript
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
````
