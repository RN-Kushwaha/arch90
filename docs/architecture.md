# Modernization architecture

## Feature layout

Each study feature owns its screens and domain logic under `src/features`. For example, `flashcards/review-session.tsx` renders the review screen and `flashcards/reviews.ts` records reviews. The `study-workspace` feature assembles the dashboard navigation and cross-feature study snapshot. Next.js route entry points live in `src/app`, reusable UI primitives in `src/components/ui`, and shared database and HTTP infrastructure in `src/lib`.

Maintenance commands in `scripts` and existing checks in `tests` are grouped by purpose. Curriculum seeding and updates live in `scripts/curriculum`.

## Ownership and boundaries

Next.js serves the UI and a Node-runtime `/api/study` endpoint. Feature modules under `src/features` validate writes and execute transactions through `src/lib/db`. React does not access SQLite or persist study state in localStorage. The one exception is a read-only bridge for explicitly importing the previous app's browser data. Server-only files are imported only by route handlers and CLI scripts; the client imports shared types and static category labels.

The app uses the same asynchronous study operations with local SQLite or hosted libSQL. Vercel requires a hosted database. Vercel Cron uses an authenticated route and persists daily claims and delivery results in the same database. The optional local worker supports desktop reminders on a Mac.

## Tables

| Area | Tables |
| --- | --- |
| Preparation | `categories`, `topics`, `questions`, `questions_fts` |
| Recall | `flashcards`, `reviews` |
| Mocks | `mocks`, `mock_items` |
| Notes and reference materials | `materials`, `material_versions` |
| Provenance | `migrations`, `imports`, `legacy_sources`, `legacy_commits`, `legacy_records` |
| Preferences and telemetry | `settings`, `activity`, `notifications`, `reminder_runs` |

Topics, notes, flashcards, and mock drafts use optimistic version checks. Reviews have caller-generated unique operation IDs, making network retries idempotent. Mock submissions are terminal and retry-safe. Content and question snapshots preserve historical meaning. FTS triggers keep full-text results synchronized with question writes and snapshot restore.

## HTTP interface

`GET /api/study` returns the current study snapshot. `view=search` accepts `q`, `tag`, and `category`; tokenized search input avoids interpreting arbitrary FTS syntax. `view=export` returns a full logical backup. `view=history`, `view=versions&id=...`, `view=legacy`, and `view=source&path=...` expose retained history and provenance.

`POST /api/study` dispatches validated topic, question, review, mock-start, mock-save, material, settings, legacy-import, full-restore, and notification-test operations. Writes reject mismatched browser origins. Responses are not cached. The server listens on available interfaces; production requires Google sign-in for the configured owner. Deploy behind HTTPS. Vercel requires a hosted database URL and token. Existing clients can still use the previous API path through a rewrite. See the [migration guide](hosted-sqlite-migration.md) for cutover.

## Migration policy

Explicit seeding with `pnpm db:seed` is additive and transactional. The seed archive lives under `scripts/curriculum/seed-data`. Runtime reads, including the sidebar guide list, come from SQLite. Existing raw values are retained even when no current feature understands their semantics. Imported practice questions without answers stay as prompts rather than becoming misleading flashcards. Sample ratings, book progress, achievements, and static charts stay in the archive and never count as actual work. Original PDF, icon, and source bytes and all main commit metadata are copied into SQLite as provenance; `.git` itself is unchanged except for the requested new branch.

Local browser snapshot restore is an explicit full replacement with a consistent pre-restore copy saved in SQLite. Hosted recovery imports a verified SQLite file into a new Turso database before switching the application to it. Invalid snapshots roll back. Database migrations are versioned independently from the content seed marker; future changes must add new migrations, not modify a deployed migration.

## Runtime limits

Mock responses save every 1.5 seconds and can also be saved manually. A response received after the deadline cannot replace previously saved text. The timer does not prevent later self-scoring. The UI shows which edits missed the deadline and offers to load the latest draft after a conflict. Use Save draft before internal navigation. Backend schedule decisions use server time. Quiz results measure self-reported performance; the daily plan is a transparent priority heuristic, not an ML prediction.

The original diagram viewer and whiteboard are restored; their current saves are versioned SQLite materials. Valid imported whiteboard histories also populate an empty canvas; imports never overwrite existing canvas work. Other unknown histories remain retrievable as original data. Native reminders require a running worker and OS permissions; Slack requires explicit local configuration.
