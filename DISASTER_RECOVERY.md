# Database Disaster Recovery & Backup Strategy

This document outlines the backup lifecycle, RTO/RPO objectives, and procedures to restore the Al-Hadi Institute PostgreSQL database in the event of data loss, corruption, or a catastrophic failure.

## 1. Objectives

- **Recovery Point Objective (RPO)**: 24 Hours. (Maximum acceptable data loss window).
- **Recovery Time Objective (RTO)**: 1 Hour. (Time required to restore service after a disaster).
- **Retention Policy**:
  - Daily backups retained for 30 days.
  - Weekly backups retained for 3 months.
  - Monthly backups retained for 1 year.

## 2. Automated Backup System

Backups are executed daily via a cron job using `scripts/db_backup.sh`.
- The script uses `pg_dump` to create a plain SQL dump.
- The dump is piped into `gzip` for compression to reduce storage costs.
- The compressed file is uploaded directly to AWS S3 (Standard-IA storage class) via the AWS CLI.

### Setting up the Cron Job
On the production database server (or a worker node with DB access), add the following to `crontab -e`:
```bash
# Run daily at 02:00 AM server time
0 2 * * * PGPASSWORD="your_db_password" /path/to/scripts/db_backup.sh >> /var/log/db_backup.log 2>&1
```

## 3. Automated Integrity Verification

A backup is only as good as its restore. To prevent discovering corrupted backups during a live emergency, `scripts/verify_backup.sh` should be run weekly.

**How it works:**
1. Downloads the most recent backup from S3.
2. Spins up a temporary, isolated PostgreSQL Docker container.
3. Restores the backup into the ephemeral container.
4. Executes a critical query (`SELECT COUNT(*) FROM users;`).
5. Alerts (via exit code 1) if the data is missing or corrupted.
6. Destroys the temporary container.

## 4. Disaster Recovery Procedure (Manual Restore)

If the production database is compromised, follow these exact steps to restore from the latest backup.

### Step 1: Halt Application Traffic
Stop the backend API containers to prevent new data from being written or corrupted during the restore process.
```bash
docker-compose stop backend
```

### Step 2: Download the Latest Backup
Identify and download the latest healthy backup from S3:
```bash
aws s3 ls s3://alhadi-db-backups/daily/
aws s3 cp s3://alhadi-db-backups/daily/alhadi_backup_YYYYMMDD_HHMMSS.sql.gz ./latest_backup.sql.gz
```

### Step 3: Drop and Recreate the Database
Connect to the PostgreSQL instance and reset the database. **WARNING: This destroys current data.**
```bash
docker exec -it alhadi_db psql -U postgres
```
Inside the `psql` shell:
```sql
-- Terminate all active connections
SELECT pg_terminate_backend(pg_stat_activity.pid)
FROM pg_stat_activity
WHERE pg_stat_activity.datname = 'alhadi' AND pid <> pg_backend_pid();

DROP DATABASE alhadi;
CREATE DATABASE alhadi;
\q
```

### Step 4: Restore the Backup
Unzip the downloaded backup directly into the fresh database container:
```bash
gunzip -c ./latest_backup.sql.gz | docker exec -i alhadi_db psql -U postgres -d alhadi
```

### Step 5: Verify & Resume Operations
1. Check the data manually: `docker exec -it alhadi_db psql -U postgres -d alhadi -c "SELECT COUNT(*) FROM users;"`
2. Restart the backend API:
```bash
docker-compose start backend
```
3. Monitor application logs for any errors.
