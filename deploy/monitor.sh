#!/usr/bin/env bash
# Basic alerting for the single server (systemd timer, provision/cloud-init.yml), as root:  ./monitor.sh
# Checks: all three containers run and report healthy; none restarted since the last check; the disk is under
# DISK_LIMIT_PERCENT; the newest encrypted backup, and its offsite copy, are under BACKUP_MAX_AGE_HOURS old. Then it pings ALERT_PING_URL
# (single-server.env): the address itself when all is well, <address>/fail with the problem names otherwise. The
# monitoring service also alerts when pings stop, which covers the whole server being down. It sends no personal data,
# database content or log lines. Exit 0 when all is well, 1 otherwise.
set -uo pipefail
cd "$(dirname "$0")" || exit 1
set -a; . ./single-server.env; set +a
DIR="${BACKUP_DIR:-/var/backups/fitworkoutfoodtracker}"
STATE="${MONITOR_STATE:-/var/tmp/fit-monitor-restarts}"
PROJECT="${MONITOR_PROJECT:-fitworkoutfoodtracker}"
problems=()

restarts=""
for service in app db proxy; do
  id=$(docker ps -aq --filter "label=com.docker.compose.project=$PROJECT" --filter "label=com.docker.compose.service=$service" --filter "label=com.docker.compose.oneoff=False" | head -1)
  if [ -z "$id" ]; then problems+=("$service-missing"); continue; fi
  read -r running health count <<< "$(docker inspect -f '{{.State.Running}} {{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}} {{.RestartCount}}' "$id")"
  [ "$running" = true ] || problems+=("$service-stopped")
  [ "$health" = unhealthy ] && problems+=("$service-unhealthy")
  before=$(grep -s "^$service $id " "$STATE" | cut -d' ' -f3)
  [ "$count" -gt "${before:-0}" ] && problems+=("$service-restarted")
  restarts+="$service $id $count"$'\n'
done
printf '%s' "$restarts" > "$STATE"

used=$(df --output=pcent / | tail -1 | tr -dc '0-9')
[ "$used" -lt "${DISK_LIMIT_PERCENT:-80}" ] || problems+=("disk-$used-percent")

# None is expected before the first night, but an empty folder is still reported: a server with no backup isn't ready.
fresh=$(find "$DIR" -maxdepth 1 -name "$POSTGRES_DB-*.dump.age" -size +0 -mmin "-$((${BACKUP_MAX_AGE_HOURS:-26} * 60))" 2>/dev/null | head -1)
[ -n "$fresh" ] || problems+=("backup-missing-or-old")
# The offsite copy too: without it, losing the server loses the data and every backup. Staging holds synthetic data only.
if [ -n "${BACKUP_RCLONE_REMOTE:-}" ]; then
  offsite=$(find "$DIR" -maxdepth 1 -name .offsite-copied -mmin "-$((${BACKUP_MAX_AGE_HOURS:-26} * 60))" 2>/dev/null)
  [ -n "$offsite" ] || problems+=("offsite-backup-missing-or-old")
elif [[ "$POSTGRES_DB" != *_staging ]]; then
  problems+=("offsite-backup-not-configured")
fi

if [ "${#problems[@]}" -eq 0 ]; then
  echo "monitor: ok (disk $used %)"; suffix=""
else
  echo "monitor: PROBLEM: ${problems[*]}"; suffix="/fail"
fi
if [ -n "${ALERT_PING_URL:-}" ]; then
  curl -fsS --max-time 15 --retry 3 -o /dev/null --data-raw "${problems[*]:-ok}" "${ALERT_PING_URL}${suffix}" || echo "monitor: the alert ping couldn't be sent"
fi
[ "${#problems[@]}" -eq 0 ]
