# VLAN SMS Sync Project - Robust Production Version

## Overview

This script syncs data from the `sent_SMS` and `vlan` tables in **live MySQL** into the `vlan_sms` table in **live PostgreSQL** in an incremental, safe, and observable way.

It is designed to handle:
- Millions of records
- Frequent scheduling (every hour or every day)
- Partial failures & retries
- MySQL data purging after ~3 months
- Schema changes in the source
- Clear visibility into success/failure and record counts

## Key Improvements (vs original)

| Area                        | How it's handled now                                                                 |
|----------------------------|--------------------------------------------------------------------------------------|
| **No duplicate records**   | Uses stable `v.ID` from MySQL as PostgreSQL primary key + `ON CONFLICT DO NOTHING`   |
| **Partial batch failures** | Every batch is transactional. Successful batches are kept; only failed batch rolls back |
| **Resume after failure**   | Automatically continues from last successful `createdAt` (high-water mark)           |
| **MySQL / PG downtime**    | Connection tests at start + rich error context + exit code 1                         |
| **Record counts**          | Logs: `fetchedFromMySQL`, `newRecordsInserted`, `duplicatesSkipped` + progress       |
| **Script failure detection**| `process.exit(1)` + structured logs + clear "FAILURE DETAILS" block in logs          |
| **3-month data purge**     | Frequent runs (recommended hourly) + automatic catch-up. Risk explained on failure   |
| **New columns in MySQL**   | Automatic schema drift detection at every run with clear warning + action items      |
| **Large datasets**         | Row streaming + configurable batch size (default 5000)                               |

## Prerequisites

Same as before (MySQL + PostgreSQL running, Node.js).

## .env Configuration (Updated)

Create `.env` in project root:

```env
# MySQL (LIVE source)
MYSQL_HOST=your-mysql-host
MYSQL_USER=your-user
MYSQL_PASSWORD=your-password
MYSQL_DATABASE=your_mysql_db          # ← preferred name (also supports MYSQL_DB)

# PostgreSQL (LIVE target)
PG_HOST=your-pg-host
PG_USER=your-pg-user
PG_PASSWORD=your-pg-password
PG_DATABASE=your_pg_db            # ← preferred name (also supports PG_DB)
PG_PORT=5432

# Optional tuning
BATCH_SIZE=5000                   # Tune for your workload (1000-10000 recommended)
START_DATE=2024-01-01             # Only used on first run (or if table is empty)
LOG_LEVEL=info
```

## Database Setup

Use the provided `setup-mysql.sql` and `setup-postgres.sql` (they are unchanged and still valid).

## Install

```bash
npm install
```

## Run

```bash
node sync-vlan-sms.js
```

For production, run via cron / systemd timer / Kubernetes CronJob, e.g. every hour:

```cron
0 * * * * cd /path/to/project && /usr/bin/node sync-vlan-sms.js >> /var/log/vlan-sync.log 2>&1
```

## How to Monitor & Alert

- **Success**: Look for `✅ SYNC COMPLETED SUCCESSFULLY` + summary numbers.
- **Failure**: Script exits with code `1`. Look for `❌ SYNC SCRIPT FAILED` block (contains fetched/inserted counts + recommended actions).
- **Schema drift**: Search logs for `SCHEMA DRIFT DETECTED`.
- Recommended: forward logs to your observability stack and alert on non-zero exit or keywords.

## Behavior on Common Scenarios

1. **Transaction / batch fails mid-run** → Only that batch is rolled back. Previous batches stay. Next run resumes automatically from the last successful record.
2. **MySQL goes down during sync** → Clear error logged. Script exits 1. On recovery + next run it continues from where it left off.
3. **PostgreSQL goes down** → Same as above. Already committed data is safe.
4. **New column added to MySQL** → Script prints prominent warning with the exact column name(s) and what to do. Sync continues for existing fields.
5. **Data older than 3 months purged from MySQL** → If a failure window was long enough that data got purged before successful sync, those records are lost (source of truth limitation). Frequent scheduling minimizes this risk.
6. **Re-running the script** → Completely safe. Already synced records are skipped thanks to stable IDs.

## Tuning for Millions of Records

- Start with `BATCH_SIZE=5000` (default).
- Increase to 8000-10000 if your PostgreSQL can handle larger multi-row inserts.
- Monitor memory and query performance on first full sync.
- Ensure `sent_SMS.createdAt` has an index in MySQL for fast incremental queries.

## Files

- `sync-vlan-sms.js` — The robust sync script (this is the main file you run)
- `setup-mysql.sql`
- `setup-postgres.sql`
- `package.json`

---

**This version is safe for production scheduling and large-scale incremental sync.** 

All critical test cases you listed have been addressed in a simple, maintainable way without over-engineering.