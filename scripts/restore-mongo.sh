#!/usr/bin/env bash
# Restore a backup made by backup-mongo.sh. Roadmap 4.4.
#
#   RESTORE_URI          the database to restore INTO. Required, and deliberately separate from MONGODB_URI so
#                        a restore test never points at production by accident.
#   BACKUP_BUCKET, BACKUP_S3_ENDPOINT, AWS_*   as for the backup (only when fetching from storage)
#
#   ./scripts/restore-mongo.sh latest              # newest backup in the bucket
#   ./scripts/restore-mongo.sh taskhub-20260310T021700Z.archive.gz
#   ./scripts/restore-mongo.sh /path/to/file.archive.gz
#
# It restores into the databases named in the archive, with --drop (collections are replaced). Run it against an
# empty or throw-away database first, then check the numbers with `npm run ledger:reconcile`.
set -euo pipefail

: "${RESTORE_URI:?RESTORE_URI is not set (the database to restore into)}"
if [ -n "${MONGODB_URI:-}" ] && [ "$RESTORE_URI" = "$MONGODB_URI" ] && [ "${I_KNOW_THIS_IS_PRODUCTION:-}" != "yes" ]; then
  echo "RESTORE_URI is the same as MONGODB_URI. Set I_KNOW_THIS_IS_PRODUCTION=yes if you really mean it." >&2
  exit 2
fi
what="${1:?usage: restore-mongo.sh latest | <object name> | <file path>}"
aws_s3() { aws ${BACKUP_S3_ENDPOINT:+--endpoint-url "$BACKUP_S3_ENDPOINT"} s3 "$@"; }

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
if [ -f "$what" ]; then
  file="$what"
else
  : "${BACKUP_BUCKET:?BACKUP_BUCKET is not set}"
  dest="${BACKUP_BUCKET%/}"
  if [ "$what" = "latest" ]; then
    what="$(aws_s3 ls "$dest/" | awk '{print $4}' | grep -E '^taskhub-[0-9]{8}T[0-9]{6}Z\.archive\.gz$' | sort | tail -n 1)"
    [ -n "$what" ] || { echo "no backups found in $dest" >&2; exit 1; }
  fi
  echo "fetching $what"
  aws_s3 cp --only-show-errors "$dest/$what" "$tmp/$what"
  file="$tmp/$what"
fi

echo "restoring $(basename "$file") ($(wc -c < "$file") bytes)"
umask 077
printf 'uri: "%s"\n' "$RESTORE_URI" > "$tmp/mongo.yml"
mongorestore --config="$tmp/mongo.yml" --archive="$file" --gzip --drop
echo "done. Now run: npm run ledger:reconcile (with MONGODB_URI pointing at the restored database)"
