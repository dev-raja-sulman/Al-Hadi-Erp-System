#!/bin/bash
# -----------------------------------------------------------------------------
# Automated Daily PostgreSQL Backup Script
# 
# Requires: pg_dump, gzip, aws-cli
# Usage: Run via cron (e.g., 0 2 * * * /path/to/db_backup.sh)
# -----------------------------------------------------------------------------

set -e

# Configuration
DB_HOST=${DB_HOST:-"localhost"}
DB_PORT=${DB_PORT:-"5432"}
DB_NAME=${DB_NAME:-"alhadi"}
DB_USER=${DB_USER:-"alhadi_admin"}
# DB_PASSWORD should be exported in the environment, e.g., PGPASSWORD

S3_BUCKET=${S3_BUCKET:-"s3://alhadi-db-backups/daily/"}
BACKUP_DIR="/tmp/db_backups"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
FILENAME="alhadi_backup_${TIMESTAMP}.sql.gz"
FILEPATH="${BACKUP_DIR}/${FILENAME}"

# 1. Create temporary directory
mkdir -p "$BACKUP_DIR"

echo "[$(date)] Starting backup of database '${DB_NAME}'..."

# 2. Dump and compress
pg_dump -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -F p | gzip > "$FILEPATH"

echo "[$(date)] Backup created locally at ${FILEPATH}"

# 3. Upload to AWS S3
echo "[$(date)] Uploading to ${S3_BUCKET}..."
aws s3 cp "$FILEPATH" "${S3_BUCKET}${FILENAME}" --storage-class STANDARD_IA

# 4. Cleanup local file
rm "$FILEPATH"

echo "[$(date)] Backup completed successfully."
