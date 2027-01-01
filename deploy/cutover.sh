#!/usr/bin/env bash
# Moves the service from one database to another on this server, or takes this server out of service. From deploy/:
#   ./cutover.sh <database> <tag> [--no-pull] [--skip-last-backup]
#                                               serve <database> with the app image <tag>. It must be one restore.sh
#                                               finished and verified, or one that was live here before
#   ./cutover.sh --fence                        this server has been replaced: stop serving, and refuse writes for good
#
# Cutover, in an order that never leaves two databases taking writes:
#   1. a last backup of the current database, if it holds the app's data and an app was deployed. --skip-last-backup
#      leaves it out, for when it can't be made (that database is damaged, or the bucket can't be reached): what was
#      written since the newest backup is then only in the old database, which is kept;
#   2. the app stops: from here, nothing can be written until step 5;
#   3. the current database is fenced: fit_app and fit_migrator lose CONNECT, and their connections are ended;
#   4. everyone is signed out of the new database, and both env files point at it (the old ones are kept beside them);
#   5. deploy.sh runs: guarded migrate step, app, health, smoke.
# Rows written to the old database after the backup that was restored aren't in the new one: that's the data loss.
# Going back is the same command with the old name. Rows written since the cutover then stay behind in the other one.
# If the release fails after step 4, the new database is the configured one and may already hold new rows: read the
# message before going back. Neither database is dropped. DNS isn't changed: on a new server, point the A record at it once this has passed.
set -euo pipefail
cd "$(dirname "$0")"
umask 077
set -a; . ./single-server.env; set +a
OLD="$POSTGRES_DB"
dc() { docker compose -f compose.production.yml -f compose.single-server.yml --env-file production.env --env-file single-server.env "$@"; }
psql_() { dc exec -T db psql -U postgres -X -At -v ON_ERROR_STOP=1 "$@"; }
log() { echo "[cutover $(date -u +%H:%M:%S)] $*"; }
fence() { # no role the app or the migrations use can connect to $1 any more, and none still is
  psql_ -q -d postgres -c "REVOKE CONNECT, TEMPORARY ON DATABASE \"$1\" FROM PUBLIC, fit_app, fit_migrator" \
    -c "SELECT count(pg_terminate_backend(pid)) FROM pg_stat_activity WHERE datname = '$1' AND usename IN ('fit_app', 'fit_migrator')" > /dev/null
  local open
  open=$(psql_ -d postgres -c "SELECT count(*) FROM pg_roles WHERE rolname IN ('fit_app', 'fit_migrator') AND has_database_privilege(oid, '$1', 'CONNECT')")
  [ "$open" = 0 ] || { log "FAILED: $1 still accepts the app's roles"; exit 1; }
  log "fenced: $1 refuses fit_app and fit_migrator"
}

if [ "${1:-}" = "--fence" ]; then
  [ "$#" = 1 ] || { echo "REFUSED: --fence takes nothing else"; exit 4; }
  echo "since $(date -u +%FT%TZ)" > .fenced # first: from now on deploy.sh and backup.sh refuse, whatever happens next
  dc stop app proxy
  fence "$OLD"
  log "THIS SERVER IS OUT OF SERVICE. Its data is still here. Remove .fenced by hand only if no other server is live."
  exit 0
fi

NEW="${1:?usage: cutover.sh <database> <tag> [--no-pull] [--skip-last-backup]  or  cutover.sh --fence}"; TAG="${2:?a tag is needed}"
BACKUP=1; PASS=()
for arg in "${@:3}"; do
  case "$arg" in
    --no-pull) PASS+=(--no-pull);;
    --skip-last-backup) BACKUP=0; PASS+=(--skip-backup);;
    *) echo "REFUSED: unknown option '$arg'"; exit 4;;
  esac
done
[ ! -e .fenced ] || { echo "REFUSED: this server is fenced ($(cat .fenced)); another one is live"; exit 4; }
[[ "$NEW" =~ ^[a-z_][a-z0-9_]{0,62}$ ]] || { echo "REFUSED: the database must be a plain lowercase name"; exit 4; }
[ "$NEW" != "$OLD" ] || { echo "REFUSED: $NEW is already the live database"; exit 4; }
# "_staging" in the name is what lifts the offsite-backup and alert rules, so a cutover can't gain or lose it.
if [[ "$OLD" == *_staging ]]; then [[ "$NEW" == *_staging ]]; else [[ "$NEW" != *_staging ]]; fi || { echo "REFUSED: $OLD and $NEW must both be staging databases, or neither"; exit 4; }
if [ "$(grep -c "/$OLD?" production.env)" != 2 ] || ! grep -qx "POSTGRES_DB=$OLD" single-server.env; then echo "REFUSED: the env files don't both name $OLD"; exit 4; fi
[ "$(psql_ -d postgres -c "SELECT count(*) FROM pg_database WHERE datname = '$NEW'")" = 1 ] || { echo "REFUSED: $NEW doesn't exist (make it with restore.sh)"; exit 4; }
mark=$(psql_ -d postgres -c "SELECT coalesce(shobj_description(oid, 'pg_database'), '') FROM pg_database WHERE datname = '$NEW'")
case "$mark" in
  "fit-restore: verified "*|"fit-cutover: was live "*) ;;
  *) echo "REFUSED: $NEW isn't a verified restore (its mark: ${mark:-none}). Its restore may have stopped partway, without some keys or unique rules. Restore again into a new name, and expect RESTORE VERIFIED."; exit 4;;
esac
[ "$(psql_ -d "$NEW" -c "SELECT to_regclass('\"Session\"') IS NOT NULL AND to_regclass('_prisma_migrations') IS NOT NULL")" = t ] || { echo "REFUSED: $NEW doesn't hold this app's tables"; exit 4; }

no_backup() {
  log "STOPPED: $1. Nothing was changed: $OLD is still the live database."
  log "If it can't be fixed now, add --skip-last-backup: what was written since the newest backup is then only in $OLD, which is kept."
  exit 1
}
if [ "$BACKUP" = 0 ]; then
  log "WARNING: no last backup of $OLD (--skip-last-backup)"
elif [ -s .deployed-tag ]; then
  holds=$(psql_ -d "$OLD" -c "SELECT to_regclass('\"User\"') IS NOT NULL") || no_backup "$OLD can't be read, so it can't be backed up"
  if [ "$holds" = t ]; then
    log "a last backup of $OLD"
    if systemctl cat fit-backup.service > /dev/null 2>&1; then sudo systemctl start fit-backup.service; else ./backup.sh; fi || no_backup "the last backup of $OLD failed"
  fi
fi
log "stopping the app: writes end here"
dc stop app
fence "$OLD"
# It was the live one, so going back to it is allowed.
psql_ -q -d postgres -c "COMMENT ON DATABASE \"$OLD\" IS 'fit-cutover: was live until $(date -u +%FT%TZ)'"
psql_ -q -d postgres -c "GRANT CONNECT, TEMPORARY ON DATABASE \"$NEW\" TO fit_migrator" -c "GRANT CONNECT ON DATABASE \"$NEW\" TO fit_app"
psql_ -q -d "$NEW" -c 'DELETE FROM "Session"' -c 'DELETE FROM "AccountToken"'
for f in production single-server; do cp -p "$f.env" "before-cutover-$f.env"; done
sed -i "s#/$OLD?#/$NEW?#" production.env
sed -i "s#^POSTGRES_DB=$OLD\$#POSTGRES_DB=$NEW#" single-server.env
log "both env files name $NEW"
if ! ./deploy.sh "$TAG" "${PASS[@]}"; then
  log "FAILED after the switch: $NEW is now the configured database, and $OLD is fenced."
  if [ -n "$(dc ps -q --status running app)" ]; then
    log "THE APP IS RUNNING on $NEW, with the release named above, and people can be writing to it. There's no need to go back: fix the cause and run ./deploy.sh <tag>."
  else
    log "THE APP IS NOT RUNNING. Fix the cause and run ./deploy.sh <tag> (with --skip-backup if it was the backup that failed)."
  fi
  log "Going back is ./cutover.sh $OLD <tag>, but $NEW may already hold new rows, from while the app ran on it: they would stay behind there."
  exit 1
fi
[ "$(psql_ -d postgres -c "SELECT count(*) FROM pg_stat_activity WHERE datname = '$OLD' AND usename IN ('fit_app', 'fit_migrator')")" = 0 ] || { log "FAILED: something still uses $OLD"; exit 1; }
log "CUTOVER DONE: $NEW is live, $OLD is fenced and kept"
