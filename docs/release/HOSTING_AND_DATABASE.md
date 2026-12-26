# Hosting and production database

Prepared 2026-12-25. **Nothing has been bought or created.** Prices were read from the providers' own pages that day, exclude VAT, and may change.

## Recommendation: one Hetzner server (option A)

| | A. Hetzner, one server | B. DigitalOcean, managed database | C. Render, fully managed |
|---|---|---|---|
| App | CX33, 4 vCPU, 8 GB: €8.99 | Basic Droplet, 2 vCPU, 4 GB: $24.00 | 1 CPU, 2 GB: $25.00 |
| Database | On the same server | Managed PostgreSQL, 1 GB: $15.15 | Smallest paid, 256 MB: $6.00 |
| Address and offsite backup | IPv4 €0.50, Object Storage €6.49 | Not priced | Not priced |
| **Monthly** | **about €16** | **about $39 and up** | **about $31 and up**; the 256 MB database is likely too small |
| Work for you | Most: updates, drills, alerts | Less: the database is theirs | Least |
| Backups | Ours: nightly, encrypted, offsite | Not stated on the pricing page | Recovery to any point in the last 3 to 7 days, by plan |
| If the server dies | Rebuild and restore: up to 24 h of data, about 4 h | The database survives | Both are replaced for you |
| Ready today | **Yes, everything in `deploy/` is built for it** | Partly: the external-database path exists, untested there | No: new configuration needed |

**Why A:** cheapest, and the only one whose exact files have been rehearsed. A small invited group can live with its weakness, one machine. **Move to B** when a day of lost data or a few hours offline is no longer acceptable.

**Availability:** on that day Hetzner's pages showed every plan here as "currently unavailable". That may be static text, so check the console. The fallback, CPX22, is €16.99 in Helsinki or €19.99 in Nuremberg, but has 4 GB of memory: fine for staging, tight for production. The Arm plans won't run the image.

**Also needed:** a domain (about $12 a year), and the free plans of healthchecks.io (20 checks) and Resend (100 emails a day). A separate staging server, a CX23, is €6.49 a month with IPv4 and can be deleted afterwards.

**Scaling:** one app container only. Sign-in and upload limits live in its memory, so a second copy would weaken them. Grow by moving to a larger server.

## The production database

| Topic | How it's set |
|---|---|
| Separate | A new PostgreSQL 18, created empty by `deploy.sh`. Never a copy of `fitdb` or `fitdb_test`, whose food catalogue holds made-up test products |
| Roles | `postgres` for setup and backups. `fit_migrator` owns the tables and is used only by the migrate step. `fit_app` can read and write rows, but can't change the schema |
| Network | On an internal Docker network, with no port open to the internet |
| Encryption | TLS required; the app refuses to start without it |
| Connections | 10 for the app. Any query is stopped after 120 seconds, and a lock wait after 15 |
| Backups | Nightly and before each release, encrypted before leaving the server, 14 days kept |
| Restore | Into a new database only, then checked. It refuses to overwrite the live one |
| Migrations | [MIGRATION_APPROVAL_PACKAGE.md](MIGRATION_APPROVAL_PACKAGE.md) |

**Limits to accept:** the backups are encrypted but the server's own disk isn't, beyond what Hetzner provides. And there's no recovery to a point between two nightly backups.
