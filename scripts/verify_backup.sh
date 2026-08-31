#!/bin/bash
# -----------------------------------------------------------------------------
# Automated PostgreSQL Backup Integrity Verification
#
# Downloads the latest backup from S3, spins up an ephemeral Postgres Docker
# container, restores the data, and runs a sanity check query.
# -----------------------------------------------------------------------------

set -e

S3_BUCKET=${S3_BUCKET:-"s3://alhadi-db-backups/daily/"}
TEMP_DIR="/tmp/pg_verify"
CONTAINER_NAME="pg_verify_temp"
DB_NAME="alhadi"

mkdir -p "$TEMP_DIR"

echo "[$(date)] Finding latest backup in S3..."
LATEST_BACKUP=$(aws s3 ls "$S3_BUCKET" | sort | tail -n 1 | awk '{print $4}')

if [ -z "$LATEST_BACKUP" ]; then
  echo "Error: No backups found in $S3_BUCKET"
  exit 1
fi

echo "[$(date)] Downloading $LATEST_BACKUP..."
aws s3 cp "${S3_BUCKET}${LATEST_BACKUP}" "$TEMP_DIR/$LATEST_BACKUP"

echo "[$(date)] Starting ephemeral PostgreSQL container..."
docker run --name "$CONTAINER_NAME" -e POSTGRES_PASSWORD=verify_pass -e POSTGRES_DB="$DB_NAME" -d postgres:15-alpine

# Wait for DB to be ready
echo "[$(date)] Waiting for PostgreSQL to initialize..."
sleep 15

echo "[$(date)] Restoring backup into container..."
gunzip -c "$TEMP_DIR/$LATEST_BACKUP" | docker exec -i "$CONTAINER_NAME" psql -U postgres -d "$DB_NAME" -q

echo "[$(date)] Running integrity checks..."
# Run a basic count query on a critical table (e.g., users) to ensure data exists
USER_COUNT=$(docker exec -i "$CONTAINER_NAME" psql -U postgres -d "$DB_NAME" -t -c "SELECT COUNT(*) FROM users;")
USER_COUNT=$(echo $USER_COUNT | xargs) # trim whitespace

if [ "$USER_COUNT" -eq 0 ] || [ -z "$USER_COUNT" ]; then
  echo "[$(date)] ❌ INTEGRITY FAILURE: Users table is empty or missing!"
  # In production, trigger an alert (PagerDuty, Slack, Email) here
  CLEANUP_CODE=1
else
  echo "[$(date)] ✅ INTEGRITY SUCCESS: Found $USER_COUNT users in the restored database."
  CLEANUP_CODE=0
fi

echo "[$(date)] Cleaning up..."
docker stop "$CONTAINER_NAME"
docker rm "$CONTAINER_NAME"
rm -f "$TEMP_DIR/$LATEST_BACKUP"

exit $CLEANUP_CODE
