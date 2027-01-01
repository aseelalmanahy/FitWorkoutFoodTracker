# Production runbook

Prepared 2026-12-25; updated 2026-12-26. **Never run on a real server,** only on throwaway machines on the PC. Background and DNS details: [PHASE_4_0_3_DEPLOYMENT.md](../PHASE_4_0_3_DEPLOYMENT.md). Where they differ, this page wins. Steps marked **OWNER** need your account, money or approval.

## 1. GitHub protection (done 2026-12-26)

Applied and read back. These are the steps, in case it must be done again.

The repository is public. GitHub creates a missing environment **without** protection the first time a workflow names it, so make these first.

1. Settings, Environments, New environment: `staging-rehearsal`. Required reviewers: you. Deployment branches: `main` only.
2. The same again for `production-release`.
3. Check:
   ```sh
   gh api repos/aseelalmanahy/FitWorkoutFoodTracker/environments --jq '.environments[] | {name, rules: [.protection_rules[].type]}'
   ```
   Both must list `required_reviewers`.
4. Settings, Rules, New branch ruleset for `main`: block force pushes and deletions. After the first CI run, also require the `check` job, which then means changes reach `main` through a pull request.

5. Settings, Advanced Security: Secret Protection and Push protection on.

No repository secrets are needed: the workflows use only GitHub's own short-lived token.

## 2. Push, then rehearse

1. `git push origin main` (a fast-forward). It starts **CI only**. Wait for it to pass.
2. The staging rehearsal, after approval 1 in [MIGRATION_APPROVAL_PACKAGE.md](MIGRATION_APPROVAL_PACKAGE.md).
3. Actions, G1 Linux image check, Run workflow.

## 3. Buy and create (OWNER)

| What | Note |
|---|---|
| Domain | Needed for HTTPS and email |
| Hetzner CX33, Ubuntu 24.04 | Paste `deploy/provision/cloud-init.yml` with your SSH public key. Cloud Firewall: 22 from your IP only; 80 and 443 from anywhere |
| Hetzner Object Storage bucket | Turn on object lock **when creating it** (it can't be added later), and a lifecycle rule that expires files after 14 days |
| Check-in monitor (healthchecks.io, free) | Period 10 minutes, grace 20 minutes, alerts to your phone |
| Resend, with the domain verified | Needed for sign-up and password resets |
| Backup key, on your own PC | `age-keygen -o fit-backup.key`. Keep it in a password manager, with an offline copy. **Never on the server.** Lose it and the backups are unreadable |

**DNS:** publish the A record. Add an AAAA (IPv6) record only after step 5's address check passes over IPv6 too. Otherwise all IPv6 visitors may share one sign-in limit.

## 4. Configure the server

As `deploy`, from the release commit's `deploy/` folder in `/opt/fitworkoutfoodtracker/deploy`:

1. Copy both `.example` files to `production.env` and `single-server.env`, fill them in, then `chmod 600` both. Three different database passwords.
2. `POSTGRES_DB=fitworkoutfoodtracker`. This is a new, empty database: nothing is copied from `fitdb` or `fitdb_test`.
3. Set `BACKUP_AGE_RECIPIENT`, `BACKUP_RCLONE_REMOTE` and `ALERT_PING_URL`. `deploy.sh` refuses production without the last two.
4. Configure rclone **as root**, which runs the backups: `sudo rclone config`.

**Food settings:** leave them out. This release is workout-only, and the app refuses to start if one is set.

## 5. First deployment

Needs approval 2 (the production migrations), and your explicit yes to deploy.

1. Tag it: `git tag -a v1.0.0 <commit> -m "First production release" && git push origin v1.0.0`.
2. Actions, Release image, Run workflow on `main`, approve it, and note the tag and digests it prints.
3. `./deploy.sh <tag>`. In order: database, guarded migrations, built-in exercises, app, HTTPS, smoke test. Compare `.deploy-history` with the digests.
4. Check that it started empty: 0 users, and only built-in exercises:
   ```sh
   docker compose -f compose.production.yml -f compose.single-server.yml --env-file production.env --env-file single-server.env \
     exec -T db psql -U postgres -d fitworkoutfoodtracker -Atc 'SELECT (SELECT count(*) FROM "User"), (SELECT count(*) FROM "Exercise"), (SELECT count(*) FROM "Food")'
   ```
5. Address check: open the site from your phone, then confirm that `docker compose … logs proxy` shows your real public address, not `172.x`.
6. Backup: `sudo systemctl start fit-backup.service`, then see the file in the bucket.
7. Alerts: `sudo systemctl start fit-monitor.service` should show as healthy at the monitor. Then prove one arrives: stop the app container, wait 10 minutes, start it again.
8. Restore drill: `./restore.sh <file> <key> restore_check`, expect `RESTORE VERIFIED`, then drop `restore_check` and remove the key from the server.

## 6. Letting people in

Registration stays closed until the privacy notice is final and reviewed (NOTICE-B). There is deliberately no way round it, and **no production account can exist before then, including yours.** Then add exact addresses to `REGISTRATION_ALLOWLIST` and restart the app. Begin with yourself.

## 7. Releases and rollback

`cutover.sh` accepts only a database for which `restore.sh` printed `RESTORE VERIFIED`, or one that was live here before.

- **Release:** new commit on `main`, CI green, Release image, `./deploy.sh <tag>`. It backs up first.
- **Automatic rollback:** if the new app doesn't start or fails its smoke test, the previous one returns and it prints `ROLLED BACK`.
- **By hand:** `./deploy.sh <previous tag>`, for as long as migrations only add.
- **Bad data:** `./restore.sh <file> <key> <new name>`, then `./cutover.sh <new name> <tag>`. It takes a last backup, stops the app, locks the old database, signs everyone out and starts the app on the new one. Never edit the database URLs by hand: that can leave two databases taking writes.
- **The last backup can't be made** (the live database is damaged, or the bucket can't be reached): `cutover.sh` stops with nothing changed. Fix it, or add `--skip-last-backup`. What was written since the newest backup is then only in the old database, which is kept. Make a backup as soon as they work again.
- **The release fails after the switch:** the message says whether the app is running. Fix the cause and run `./deploy.sh <tag>`. Going back leaves behind anything written to the new database.
- **Going back:** the same command with the old name. What was written since the cutover stays behind in the other database.
- **Everything lost:** create a new server and repeat section 4 with **new passwords and a new backup folder**. Fetch the newest `.age` file from the old folder, restore it, cut over, then point the A record at the new server. Remove the key from the server.
- **The old server comes back:** run `./cutover.sh --fence` on it **before anything else**. It then serves nothing, refuses writes and can't send an old backup.
- **After every restore:** delete again any account deleted since that backup (S-14). Everyone must sign in again.
- Targets: at most 24 hours of data lost, back within 4 hours.

## 8. Operating it

| When | Do |
|---|---|
| Alert | The ping names the problem, for example `app-unhealthy` or `disk-85-percent`. Look with `docker compose … ps` and `logs --tail 100` |
| Each release | Read `npm audit`. Review `[preflight]` lines and repeated `Database error` lines in the log |
| Monthly | Restore drill. Update the three pinned image digests, rebuild and release. Reboot if Ubuntu asks for it |

A single `Database error: details withheld` at each start is expected. It's a Prisma notice about OpenSSL, hidden by the app's log filter; the connection itself is encrypted.
