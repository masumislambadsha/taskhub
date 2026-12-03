#!/usr/bin/env bash
# Nightly MongoDB backup to S3-compatible storage (Cloudflare R2, Backblaze B2, AWS S3). Roadmap 4.4.
#
#   MONGODB_URI          what to back up (never printed)
#   BACKUP_BUCKET        s3://bucket/prefix  (no trailing slash needed)
#   BACKUP_S3_ENDPOINT   optional, for R2 or B2: https://<account>.r2.cloudflarestorage.com
#   BACKUP_KEEP_DAYS     how many days to keep (default 14)
#   AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY   the storage's keys
#
# Run it from cron: 17 2 * * * cd /opt/taskhub && ./scripts/backup-mongo.sh >> /var/log/taskhub-backup.log 2>&1
# An old backup is only deleted after the new one is uploaded, so a failed run never shrinks what you have.
set -euo pipefail

: "${MONGODB_URI:?MONGODB_URI is not set}"
: "${BACKUP_BUCKET:?BACKUP_BUCKET is not set (for example s3://my-bucket/taskhub)}"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
[[ "$KEEP_DAYS" =~ ^[0-9]+$ ]] && [ "$KEEP_DAYS" -ge 1 ] || { echo "BACKUP_KEEP_DAYS must be a whole number of days" >&2; exit 2; }
DEST="${BACKUP_BUCKET%/}"
aws_s3() { aws ${BACKUP_S3_ENDPOINT:+--endpoint-url "$BACKUP_S3_ENDPOINT"} s3 "$@"; }

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
name="taskhub-${stamp}.archive.gz"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

echo "[$(date -u +%FT%TZ)] dumping to $name"
# The URI goes in a private config file, not on the command line, so it does not show up in `ps`.
umask 077
printf 'uri: "%s"\n' "$MONGODB_URI" > "$tmp/mongo.yml"
mongodump --config="$tmp/mongo.yml" --archive="$tmp/$name" --gzip --quiet
size="$(wc -c < "$tmp/$name")"
# An empty or tiny archive means the dump did not really work; stop before uploading and pruning anything.
if [ "$size" -lt 1024 ]; then echo "backup is only $size bytes: refusing to upload" >&2; exit 1; fi

aws_s3 cp --only-show-errors "$tmp/$name" "$DEST/$name"
echo "[$(date -u +%FT%TZ)] uploaded $name ($size bytes)"

# Keep the newest KEEP_DAYS days. Dates come from the file names, not the storage's clock.
cutoff="$(date -u -d "-${KEEP_DAYS} days" +%Y%m%d)"
aws_s3 ls "$DEST/" | awk '{print $4}' | while read -r f; do
  [[ "$f" =~ ^taskhub-([0-9]{8})T[0-9]{6}Z\.archive\.gz$ ]] || continue
  day="${BASH_REMATCH[1]}"
  if [ "$day" -lt "$cutoff" ]; then
    aws_s3 rm --only-show-errors "$DEST/$f"
    echo "[$(date -u +%FT%TZ)] deleted $f (older than $KEEP_DAYS days)"
  fi
done
echo "[$(date -u +%FT%TZ)] done"
