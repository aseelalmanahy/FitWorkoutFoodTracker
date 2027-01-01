#!/usr/bin/env bash
# Nightly (systemd timer, provision/cloud-init.yml) and before every deploy: an encrypted, verified database backup.
#   ./backup.sh
# 1. pg_dump inside the db container (custom format), into a root-only temporary file;
# 2. pg_restore --list on it, so an unreadable dump fails here and not at a restore;
# 3. age-encrypted to the owner's PUBLIC key (BACKUP_AGE_RECIPIENT): the server can write backups but never read them;
# 4. the plaintext shredded; the .age file kept in /var/backups/fitworkoutfoodtracker, and copied offsite with rclone
#    when BACKUP_RCLONE_REMOTE is set; anything older than BACKUP_RETENTION_DAYS removed in both places.
# Prints sizes and counts, never data. Exit non-zero on any failure (the timer's failure is the alert, G6).
set -euo pipefail
cd "$(dirname "$0")"
# A fenced server (cutover.sh --fence) has been replaced: its old data must never become the newest backup.
[ ! -e .fenced ] || { echo "REFUSED: this server is fenced ($(cat .fenced)); another one is live"; exit 4; }
set -a; . ./single-server.env; set +a
: "${BACKUP_AGE_RECIPIENT:?}" "${POSTGRES_DB:?}"
[[ "$BACKUP_AGE_RECIPIENT" == age1* ]] && [[ "$BACKUP_AGE_RECIPIENT" != *CHANGE_ME* ]] || { echo "REFUSED: BACKUP_AGE_RECIPIENT must be an age public key"; exit 4; }
DIR="${BACKUP_DIR:-/var/backups/fitworkoutfoodtracker}"
DAYS="${BACKUP_RETENTION_DAYS:-14}"
umask 077; mkdir -p "$DIR"
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
plain=$(mktemp "$DIR/.dump-XXXXXX"); trap 'shred -u "$plain" 2>/dev/null || rm -f "$plain"' EXIT
dc() { docker compose -f compose.production.yml -f compose.single-server.yml --env-file production.env --env-file single-server.env "$@"; }

dc exec -T db pg_dump -U postgres -d "$POSTGRES_DB" -Fc --no-owner --no-privileges > "$plain"
entries=$(dc exec -T db pg_restore --list < "$plain" | grep -c 'TABLE DATA' || true)
[ "$entries" -gt 0 ] || { echo "FAILED: the dump lists no table data"; exit 1; }
out="$DIR/$POSTGRES_DB-$STAMP.dump.age"
age -r "$BACKUP_AGE_RECIPIENT" -o "$out" "$plain"
echo "backup: $(basename "$out"), $(stat -c %s "$out") bytes encrypted, $entries tables of data"

if [ -n "${BACKUP_RCLONE_REMOTE:-}" ]; then
  # Upload only. The server never deletes offsite copies, so a compromised server can't erase the backups: offsite
  # retention is the bucket's own lifecycle rule (expire after BACKUP_RETENTION_DAYS), with object lock if available.
  rclone copy "$out" "$BACKUP_RCLONE_REMOTE" --immutable
  # Read back what the destination holds, and compare it with the local file, before calling it copied.
  rclone check "$DIR" "$BACKUP_RCLONE_REMOTE" --one-way --include "/$(basename "$out")" 2> /dev/null || { echo "FAILED: the offsite copy doesn't match"; exit 1; }
  touch "$DIR/.offsite-copied" # monitor.sh reads its age
  echo "offsite: copied and checked at $BACKUP_RCLONE_REMOTE (retention is the bucket's lifecycle rule)"
fi
# Every database's backups, not only the live one's: after a cutover the old name's would otherwise stay for good. Only
# files named as this script names them, and only after today's backup succeeded.
OURS='*-[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]T[0-9][0-9][0-9][0-9][0-9][0-9]Z.dump.age'
find "$DIR" -maxdepth 1 -type f -name "$OURS" -mtime +"$DAYS" -delete
echo "local: $(find "$DIR" -maxdepth 1 -type f -name "$OURS" | wc -l) backups kept"
