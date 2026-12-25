-- TEMPLATE, never run. Least privilege for a production database, once one exists (owner decision 5).
-- Replace the database name, and set passwords out of band, never in this file or in shell history.

-- fit_migrator owns the schema and is used only by the separate migration step.
CREATE ROLE fit_migrator LOGIN;
-- fit_app is what the running application uses: rows only, with no way to change the schema.
CREATE ROLE fit_app LOGIN;
-- Limits for the running app, so that one slow or stuck query can't hold its few connections. An export and an account
-- deletion may take up to 120 seconds; the app sets shorter lock waits of its own where a person is waiting.
ALTER ROLE fit_app SET statement_timeout = '120s';
ALTER ROLE fit_app SET idle_in_transaction_session_timeout = '120s';
ALTER ROLE fit_app SET lock_timeout = '15s';

REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO fit_migrator;
GRANT USAGE ON SCHEMA public TO fit_app;

-- Run as fit_migrator, so that tables it creates later are covered too.
ALTER DEFAULT PRIVILEGES FOR ROLE fit_migrator IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO fit_app;
ALTER DEFAULT PRIVILEGES FOR ROLE fit_migrator IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO fit_app;

-- Those default privileges also reach Prisma's own history table, _prisma_migrations, which the migrator creates on its
-- first deploy: checked live, fit_app could then forge a migration as applied, or erase one. The app never reads it.
-- scripts/migrate-approved.cjs (the image's migrate step) removes every other role's access to it after each successful
-- deploy, as its owner. Run the migrations only through that step.

-- Backups use a separate read-only role, or the provider's own mechanism. See docs/PHASE_4_0_3_BACKUP_RECOVERY.md.
