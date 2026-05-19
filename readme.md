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
