# Arch90 — Technical Lead & Architect interview practice

A Next.js application for React architecture, Node.js performance, AWS system design, and engineering leadership. All application content, progress, mock responses, review schedules, notes, settings, imports, and activity history are stored in SQLite.

## Run locally

Use Node.js 22.22.2+, 24.15+, or 26+ (an actively supported LTS is recommended) and pnpm. Dependencies are pinned; use the committed lockfile.

```sh
pnpm install --frozen-lockfile
pnpm db:migrate
pnpm db:seed
pnpm dev
```

`pnpm db:seed` is a one-time setup for a database that needs the starter curriculum. Dev and production startup can open an empty database without loading the starter content.

Open [http://127.0.0.1:9002](http://127.0.0.1:9002). Next.js listens on available network interfaces by default. It is a single-user app; all signed-in devices share the same data.

For the app and reminder worker together:

```sh
pnpm dev:all
```

Production mode: `pnpm build`, then `pnpm start` (port defaults to 3000; set `PORT` to change it). Production requires Google sign-in configuration. For a local deployment, run `pnpm notifications` separately for reminders. Closing the website does not stop a separately running worker; shutting down the worker or Mac stops reminder checks.

## Study workflow

- **Start here:** 88 prioritized topics across four categories. Track completion, target dates, and notes. Original guide skills and 32 scenario exercises are included.
- **Knowledge bank:** 32 answered lead-level scenarios, four original foundation flashcards, and 41 preserved interview prompts. Search answers and failure modes with SQLite FTS5; intersect category and tag filters. Adding an answered scenario also creates its flashcard.
- **Active recall:** write a Feynman-style explanation before revealing an answer. Again/Hard/Good/Easy map to SM-2 quality 1/3/4/5. Store repetitions, ease factor, interval, due time, explanation, and previous/next schedules. Successful intervals begin at 1 and 6 days and then grow by the previous ease factor; minimum ease is 1.3. Again resets repetitions with a one-day interval. Times are stored as UTC ISO strings.
- **Mocks:** timed, interleaved papers alternate React, Node.js, AWS, and leadership. Drafts autosave every 1.5 seconds; use Save draft before navigating away. The server enforces the deadline: only responses saved before expiry count. Self-scoring remains available after expiry. Unanswered responses score zero. Scores of 0–2 immediately prioritize the concept for revision. Model answers appear after submission. Self-scores are practice feedback, not an objective readiness certification.
- **Dashboard:** real category completion, due cards, self-score trends, weak-tag miss ratios, and a time-budgeted daily plan. The plan mixes categories and prioritizes overdue topics and mock weaknesses.
- **Notes & materials:** original guides, resources, videos, book metadata, documents, and notes. Editing preserves earlier versions. Imported HTML is rendered as text. Placeholder PDFs remain preserved and are not full books.
- **History:** recall explanations, study activity, and the 288 original main-branch commits. Git itself retains the complete original history.

## Data preservation and migration

`scripts/curriculum/seed-data/original-study-content.json` is the source archive for the explicit seed command. It contains extracted study content, a copy of all 119 original tracked files including the Next.js source and manifests, and main-branch commit metadata. Binary files are encoded as base64. Archived sample completion percentages are kept as reference data.

`pnpm db:migrate` prepares the local schema. `pnpm db:seed` explicitly loads the starter curriculum and archive into your local SQLite database in one transaction. It is safe to rerun and preserves existing progress. Hosted deployments use the SQLite database you import into Turso. The running app reads guide navigation and study content directly from SQLite. The baseline import produces 197 structured records: 88 topics, 77 questions, and 32 materials. Four duplicate sample notes from the original page and panel are deduplicated; both raw source collections remain preserved. Unknown/raw data is retained in `legacy_records`, and original files and Git metadata are queryable in `legacy_sources` and `legacy_commits`.

Data that only existed in a browser cannot be read from the Git checkout. In **Settings & migration**, import a JSON export from the old app, or use **Import legacy browser data** at its original browser origin. Imports preserve the original values, including unknown histories, diagrams, ratings, and whiteboard data. Exact file content is deduplicated; distinct imports are retained separately. Recognized self-assessment ratings are available in Assessment and AI Roadmap until you save a current assessment. Other legacy progress is preserved verbatim. Supported notes/documents and Q&A records also become usable study materials. The old export omitted component-only quick notes and flashcards; unsaved/in-memory edits that have already been lost cannot be recovered.

The original sidebar, architecture diagrams and whiteboard are active. Whiteboard and custom diagram saves use SQLite. The video library plays YouTube videos and searches the YouTube Data API when YOUTUBE_API_KEY is configured. The e-book library opens PDFs, accepts files up to 7 MB, and stores files, reading positions and bookmarks in SQLite. Documents use the original full Tiptap formatting toolbar and SQLite version history. AI chat, Quick Assist, skill plans and roadmaps use Google Gemini; configure GEMINI_API_KEY in .env.local and restart. Your prompt is sent to Google when you use these features. Google sign-in protects the app. Quick Notes, Documents, and Study Materials use the SQLite library. Valid imported whiteboard tabs populate an empty canvas; raw imports are retained.

## Update study content

Run `pnpm db:add-engineering-content` to add the engineering interview pack to your local database. It contains 40 answered questions and flashcards (five recall prompts and five scenarios per subject), eight study chapters with practical exercises, four timed questionnaires with answer keys and scoring rubrics, and 40 checklist skills across Node.js, React, AWS, and leadership. Open **Roadmap** for chapters, **Knowledge Bank** for worked answers, **Flashcards** for recall, and **Notes & materials** for questionnaires. Filter the question bank by the `engineering-interviews-v1` tag. Answered questions also become candidates for mock papers.

The pack is loaded explicitly, never at application startup. Loading it again preserves existing answers, edited materials, checklist completion, and review schedules. Pack content and further-reading links live in `scripts/curriculum/packs/engineering-interviews-v1.ts`. For a hosted database, review locally first, then set the Turso variables and run `pnpm db:add-engineering-content --hosted` explicitly. The database and file storage remain unchanged apart from these additive study records.

To remove unchanged starter examples and repository archive rows from a local database, run `pnpm db:clean-starter-clutter`. The command first creates and verifies a backup, then retains edited content, scheduled or reviewed cards, mock references, and saved bookshelf selections. It preserves the engineering pack and the import marker that prevents accidental reseeding, repairs pack chapter grouping under the four subjects, and compacts SQLite. Personal settings and mock history are retained. This command refuses hosted configuration; the original source archive also remains in Git.

Use **Knowledge Bank → Add scenario** to save new questions and their answers. Answered scenarios also become flashcards and candidates for mock papers. Use **Notes & materials**, **Quick Notes**, and **Documents** to create or edit notes and documents. You can add reference videos and upload PDFs from their library pages. These writes go directly to the active database and are available on your other signed-in devices.

Use a reviewed JSON file to revise existing questions or guide chapters. Pass it to `pnpm db:update-content path/to/updates.json`. Run it against your local database first. For hosted updates, set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` in the shell before running the same command.

```json
{
  "questions": [
    { "id": "scenario-1", "answer": "Measure the rerenders with React Profiler before changing state placement." }
  ],
  "guides": [
    { "id": "guide-nodejs-backend", "description": "Practice runtime profiling, overload handling, and failure recovery." }
  ]
}
```

Find question IDs via the signed-in `/api/study?view=search` endpoint or a Settings snapshot export. Guide IDs are `guide-<slug>` using the slug from the chapter URL. The command updates the fields you supply, retains question IDs and existing reviews, versions changes to guides, and leaves historical mock answers as originally recorded. Repeating the same file is safe. Keep the seed archive as the historical baseline.

## Backups and restore

The default database is `data/arch90.sqlite`. SQLite WAL mode, foreign keys, transactions, idempotent reviews/imports, and optimistic versions protect updates. Topics and notes retain change history. Mock papers snapshot the question text, answers, tags, and rubric so future content changes cannot rewrite past attempts.

```sh
pnpm db:backup
```

This creates a consistent standalone SQLite backup in `data/backups/` using SQLite's backup API. Do not copy only the live `.sqlite` file while WAL writes are active. Database files and exports contain personal study data; the `data/` directory is ignored by Git.

Settings exports streamed JSONL snapshots. On a local deployment, Settings restores JSONL and legacy JSON in one SQLite transaction after validating the structure and references. The prior rows are saved before replacement and can be downloaded from Settings. Hosted recovery restores to a new SQLite file, then imports and verifies a new Turso database. Legacy import is additive; full snapshot restore replaces active data after an explicit UI confirmation. JSON exports include content and history but never the Slack webhook, which is read only from the environment.

To use a different database, set `ARCH90_DB_PATH` to an absolute path. Next.js reads `.env.local`; command-line scripts use dotenv's `.env`. Put shared worker configuration in `.env` or export it in your shell so both processes use the same database. Do not point web and worker at different databases.

## Local reminders

Set your timezone, reminder hour, and enabled channels in Settings. The worker checks once per minute during that local hour and attempts each enabled channel once per calendar day, using SQLite claims to prevent duplicates across processes. There are no reminders when nothing is due. Delivery attempts and failures remain in SQLite. Failed or interrupted daily attempts are not automatically retried that day; use Test notification to diagnose them.

macOS desktop notifications use `node-notifier` and require OS notification permission. If the test reports that permissions are blocked, allow `terminal-notifier` in macOS System Settings → Notifications and retry. “Submitted” means accepted by the notifier, not proof the OS displayed a banner. Optional Slack alerts require `SLACK_WEBHOOK_URL` in `.env`, and enabling Slack in Settings. The Test notification button uses saved preferences. It performs real delivery to enabled channels.

## Architecture and checks

`src/app` contains individual Next.js App Router pages, `src/components` groups the React/shadcn interface by feature, `src/features` groups domain operations and types by feature, `src/lib/db` provides SQLite and libSQL access, and `scripts` holds the seed, backup, and reminder commands. The database uses the Node.js runtime, not Edge. No separate Express server or client project is needed. Old `client/node_modules` artifacts remain ignored and are not used.

```sh
pnpm typecheck
pnpm test
pnpm build
pnpm audit
```

The tests use isolated temporary/in-memory databases. They check seed completeness/idempotency, full-text filtering, SM-2 math, stale updates and retry safety, timed mock behavior, weak concept scheduling, lossless legacy imports, full snapshot rollback/restore, disk persistence, daily budgets, and notification suppression without sending real alerts.

Algorithm reference: [SuperMemo SM-2](https://www.super-memory.com/english/ol/sm2.htm).

## Google sign-in

Create a Google OAuth client of type **Web application**. Register an exact callback for each deployment, such as `https://your-domain.example/api/auth/callback/google` and `http://localhost:9002/api/auth/callback/google` for local testing. Configure `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `AUTH_SECRET` (generate with `openssl rand -hex 32`), and `ARCH90_OWNER_EMAIL` in `.env.local` or through Vercel environment settings. If your Google OAuth app is in testing mode, add the owner as a test user.

Only the verified Google account matching the owner email can enter. Auth.js stores the session in an encrypted cookie. SQLite continues to hold study data without a credential or session table. The old `ARCH90_PASSWORD_HASH` setting is obsolete. Use **Sign out** in Settings when needed.

For isolated development without Google credentials, run `ARCH90_ALLOW_UNAUTHENTICATED_DEV=1 pnpm dev --hostname 127.0.0.1`. This opt-in bypass is disabled in production and on Vercel.

## Feature review

The active interview-prep workflow keeps the checklist, knowledge bank, SM-2 flashcards, timed mocks, progress dashboard, study plan and reminders. The original roadmap chapters, assessment, Quick Notes, documents, bookmarks, video library, e-book reader, diagrams, whiteboard, AI chat and Quick Assist are available. Video discovery and Gemini are optional configured network services. Google sign-in protects the single-owner workspace. Firebase cloud sync and fake dashboard achievements are intentionally not reintroduced into this single-user local workflow. Original source and data remain in the seed archive and SQLite provenance tables.

Some earlier UI features are represented by simpler equivalents. The built-in PDF viewer opens uploaded files, and notes and documents share the SQLite library. Imported legacy browser storage must be explicitly imported from Settings.

## AI interview practice

Set a server-side `GEMINI_API_KEY` in `.env.local` or on Vercel. `GEMINI_MODEL` optionally selects the model. Genkit validates structured results for the architecture coach, assessment roadmap, and video recommendations. AI requests send prompts, recent conversation turns, or relevant assessment and video-library details to Gemini.

- **AI Chat and Quick Assist** open the same SQLite conversations from any page. Start separate threads for different interview topics. The coach receives up to six recent complete turns. The earlier single conversation remains available.
- **AI Roadmap** uses your saved assessment and weekday, weekend, and plan-length sliders. Each week includes a practice drill, a deliverable, and a way to judge it. Generated plans are saved in SQLite.
- **Videos** ranks talks already in your library and suggests a recall or design exercise for each. YouTube discovery still uses the separate YouTube Data API key.
- **Review and save** lets you edit an AI suggestion before adding a due flashcard or an incomplete checklist item. AI chat and roadmap records are included in existing SQLite backups and exports.

To verify the production AI path without a Gemini key, run `pnpm build` followed by `pnpm test:production:ai`. The test starts the built server on loopback, creates a temporary SQLite database, and exercises Genkit's Google transport with fixture responses. It also checks that the AI routes reject missing sessions and sessions for a different account.

Genkit and the Gemini plugin are pinned to 1.44.0. Genkit Core declares Zod 3 and uses its v3 API. The override selects Zod 4.6.7, and the pnpm patch switches Core's imports to that package's `zod/v3` compatibility entry point. This keeps the Genkit API working on a Zod version outside the advisory's affected range. Remove the override and patch together after upgrading to an upstream release that supports a patched Zod version. Run the production AI test and `pnpm audit --prod` after upgrading. [Zod advisory](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)

## Hosted deployment

Arch90 runs on Vercel with Turso libSQL, Google sign-in, and Vercel Cron. Use this checklist for the first deployment and the [hosted migration guide](docs/hosted-sqlite-migration.md) for detailed commands.

### Prepare the release

- [ ] Review and commit the intended release files, including `pnpm-lock.yaml`, the Genkit patch in `patches/`, and `tests/ai/`. Keep `.env.local`, SQLite files, and backups out of Git.
- [ ] Connect the release branch to Vercel as a Next.js project. Select Node.js 24.x and use the pnpm version pinned in `package.json` with the committed lockfile. Use a separate Turso database for preview deployments.
- [ ] From the release revision, run `pnpm install --frozen-lockfile`, `pnpm build`, `pnpm test`, `pnpm audit --prod`, and `pnpm test:production:ai`. The production AI test uses fixture responses and a temporary database.

### Configure Vercel and Google

Set server secrets in Vercel's production environment.

| Feature | Environment variables |
| --- | --- |
| Hosted SQLite | `TURSO_DATABASE_URL` and a write-capable `TURSO_AUTH_TOKEN` |
| Google sign-in | `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `AUTH_SECRET`, `ARCH90_OWNER_EMAIL` |
| Scheduled checks | `CRON_SECRET` |
| Slack delivery | `SLACK_WEBHOOK_URL`, if you want Slack reminders |
| Live Gemini | `GEMINI_API_KEY`, plus `GEMINI_MODEL` if you need to override the default |
| YouTube discovery | `YOUTUBE_API_KEY`, if you want search in Discover |

- [ ] Choose the production HTTPS hostname and register its exact callback, `https://<your-host>/api/auth/callback/google`, on the Google OAuth web application. If the OAuth app is in testing mode, add the owner account as a test user.
- [ ] Use separate strong values for `AUTH_SECRET` and `CRON_SECRET`. Leave `ARCH90_ALLOW_UNAUTHENTICATED_DEV` unset in Vercel.
- [ ] Confirm the reminder schedule. The default is once daily in the 04:00 UTC window. To use the reminder hour saved in Arch90, choose a plan that supports hourly cron, update `vercel.json` to `0 * * * *`, and set `ARCH90_CRON_MODE=hourly`. [Vercel cron limits](https://vercel.com/docs/cron-jobs/usage-and-pricing)

### Move and verify the study database

- [ ] Pause local study writes and take a fresh, consistent backup with `pnpm db:backup`.
- [ ] Import that exact backup into a **new** Turso libSQL database. Use a different database name if `arch90` already exists.

  ```sh
  turso db create arch90 --from-file /absolute/path/to/backup.sqlite
  pnpm db:hosted-check
  pnpm db:hosted-verify /absolute/path/to/backup.sqlite
  ```

- [ ] Run the checks with the new database URL and a token. Confirm all reported table comparisons pass before making any production edits. Keep the verified SQLite backup. On a disposable Turso target, rerun the verifier with `--probe-search` and a write-capable token to verify the insert, update, and delete search triggers. The probe rolls back.
- [ ] Test recovery on a disposable database. Run `pnpm db:restore-jsonl backup.jsonl /absolute/path/to/new.sqlite`, then import the verified file into a new Turso database. Local Settings supports browser restore for JSONL up to 512 MiB and legacy JSON up to 100 MiB.

### Smoke-test the live app

- [ ] Sign in as the owner on desktop and phone. Confirm signed-out requests and a different Google account are denied access to study data.
- [ ] Open an existing mock, review history, note, and PDF bookmark. Save a small checklist edit on one device and confirm it appears on the other after refresh.
- [ ] With a real Gemini key, open Quick Assist, ask a follow-up, generate a roadmap from a saved assessment, rank videos already in your library, and save one flashcard and one checklist draft. Verify both appear in their study queues. If YouTube search is enabled, try a discovery query too.
- [ ] If Slack is enabled, use **Test notification**. After the first scheduled run, confirm the outcome in Vercel logs and Arch90's notification history. A run may correctly skip delivery when nothing is due.
- [ ] Download a fresh hosted snapshot. Once the data comparison, owner sign-in, and cross-device write checks pass, use Turso as the source of truth. If you roll back the app after production writes, keep the current Turso database so those writes stay available.
