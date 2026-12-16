# Deploy Arch90 with Turso and Vercel

Use a **libSQL** database on Turso. Arch90 uses its SQLite FTS5 schema and existing transaction semantics.

1. Stop writing to the local app for the cutover. For a fresh setup, run `pnpm db:migrate` and `pnpm db:seed` first. Run `pnpm db:backup` and keep the resulting file. The command uses SQLite's online backup API and verifies integrity. To use a nondefault source, provide `ARCH90_DB_PATH` in the environment.
2. Import the backup into a **new** Turso database with `turso db create arch90 --from-file /absolute/path/to/backup.sqlite`. Choose another unused name if needed. Importing the complete file preserves the schema, FTS index, migration history, PDFs, saved notes, review schedule, mock attempts, and original source archive.
3. With a database token and URL set through `TURSO_AUTH_TOKEN` and `TURSO_DATABASE_URL`, run `pnpm db:hosted-check`, then `pnpm db:hosted-verify /absolute/path/to/backup.sqlite`. The verifier compares application tables and schema definitions against the exact snapshot and samples FTS results. On a disposable Turso target, add `--probe-search` to verify FTS trigger behavior with a write-capable token. The probe rolls back. A read-only token is enough for verification. Keep local writes paused until the verification passes and the hosted app becomes the source of truth.
4. Set both Turso variables on Vercel with a write-capable runtime token. Set `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `AUTH_SECRET`, `ARCH90_OWNER_EMAIL`, and a random `CRON_SECRET`. Register `https://your-domain.example/api/auth/callback/google` in the Google OAuth client. Set `SLACK_WEBHOOK_URL` to enable Slack delivery and preserve any AI or video discovery keys you use. Keep preview deployments pointed at a separate database. There is no local SQLite fallback on Vercel.
5. Deploy the project using pnpm. Sign in, open an existing mock and a PDF, then make a small study edit and verify it from a second device. Enable Slack in Settings and use **Test notification**. Vercel Cron runs in production deployments.

The default cron runs daily in the 04:00 UTC window and works on Hobby. Change the UTC slot in `vercel.json` to adjust the daily schedule. For a Vercel plan that supports hourly cron, use `0 * * * *` in `vercel.json` and set `ARCH90_CRON_MODE=hourly`. The hourly handler checks the saved study timezone and reminder hour. Slack alerts can reach desktop and mobile clients. Native desktop alerts are available when running the optional local worker on a Mac. Delivery is attempted at most once per local date. Slack failures are recorded and the Settings test can retry delivery manually.

## Recover a hosted snapshot

1. Download a JSONL snapshot from Settings or use a previously saved export. Pause study writes before taking a final backup or switching databases.
2. Run `pnpm db:restore-jsonl backup.jsonl /absolute/path/to/new.sqlite`. This validates the snapshot and refuses to overwrite an existing file.
3. Run `turso db create arch90-recovered --from-file /absolute/path/to/new.sqlite` with an unused database name.
4. With the new URL and token set for the CLI, run `pnpm db:hosted-verify /absolute/path/to/new.sqlite`. After verification, point Vercel at the new database and deploy. Retain the original database until you confirm the cutover.

The hosted app exports backups and keeps browser file imports additive. To recover an older JSON snapshot, restore it in a local SQLite deployment and export the result as JSONL before following these steps.

- [Turso create database reference](https://docs.turso.tech/cli/db/create)
- [Vercel cron plan limits](https://vercel.com/docs/cron-jobs/usage-and-pricing)
