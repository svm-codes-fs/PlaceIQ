#!/usr/bin/env bash
# Nightly backup of PlaceIQ: the database and uploaded resumes.
# Installed by deploy_vm.sh as /etc/cron.d/placeiq-backup (runs 02:15 server time).
# Keeps the last 14 days in /var/backups/placeiq.
#
# Restore (on the same or a new server, after deploy_vm.sh has run once):
#   gunzip -c db-YYYY-MM-DD.sql.gz | sudo docker compose -f /opt/placeiq/docker-compose.prod.yml exec -T postgres \
#     sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
#   sudo docker compose -f /opt/placeiq/docker-compose.prod.yml exec -T api tar -xzf - -C /srv < uploads-YYYY-MM-DD.tar.gz
#
# These copies live on the same server. For real student data, also copy them somewhere else
# (for example an Azure Storage container) so a lost server does not mean lost data.
set -euo pipefail

DIR=/opt/placeiq
OUT=/var/backups/placeiq
KEEP_DAYS=14
STAMP="$(date +%F)"
COMPOSE=(docker compose -f "$DIR/docker-compose.prod.yml")

mkdir -p "$OUT"
chmod 700 "$OUT"
cd "$DIR"

"${COMPOSE[@]}" exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner' \
  | gzip > "$OUT/db-$STAMP.sql.gz.part"
mv "$OUT/db-$STAMP.sql.gz.part" "$OUT/db-$STAMP.sql.gz"

"${COMPOSE[@]}" exec -T api tar -czf - -C /srv uploads > "$OUT/uploads-$STAMP.tar.gz.part"
mv "$OUT/uploads-$STAMP.tar.gz.part" "$OUT/uploads-$STAMP.tar.gz"

chmod 600 "$OUT"/*-"$STAMP".*
find "$OUT" -maxdepth 1 -type f \( -name 'db-*.sql.gz' -o -name 'uploads-*.tar.gz' \) -mtime +"$KEEP_DAYS" -delete

echo "Backup written: $OUT/db-$STAMP.sql.gz and uploads-$STAMP.tar.gz"
