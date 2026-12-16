import { randomUUID } from "node:crypto";
import { z } from "zod";
import { timestamp } from "@/lib/db/sqlite";
import type { Query, Store } from "@/lib/db/store";
import { activity } from "@/features/activity-history/record";
import { InputError } from "@/lib/http/input-error";
import { categories } from "@/features/study-workspace/categories";
import { tagsSchema } from "@/features/knowledge-bank/questions";
import { settingsSchema } from "@/features/settings/preferences";

export const exportTables = [
  "categories",
  "topics",
  "questions",
  "flashcards",
  "reviews",
  "materials",
  "material_versions",
  "mocks",
  "mock_items",
  "activity",
  "imports",
  "legacy_sources",
  "legacy_commits",
  "legacy_records",
  "settings",
  "notifications",
  "reminder_runs",
] as const;
async function snapshotTables(db: Query) {
  const tables: Record<string, Record<string, unknown>[]> = {};
  for (const table of exportTables)
    tables[table] = await db.all(`SELECT * FROM ${table}`);
  return tables;
}

export async function exportData(db: Store) {
  return db.read(async (db) => ({
    format: "arch90-sqlite-v1",
    exported_at: timestamp(),
    tables: await snapshotTables(db),
  }));
}
const snapshotRow = z.record(
  z.string(),
  z.union([z.string(), z.number(), z.null()]),
);
type SnapshotRow = z.infer<typeof snapshotRow>;
export type SnapshotTable = (typeof exportTables)[number];

function validateSnapshotRow(table: SnapshotTable, row: SnapshotRow) {
  if (table === "topics" || table === "questions" || table === "mock_items") {
    if (typeof row.tags !== "string")
      throw new InputError("Invalid tag data in snapshot");
    tagsSchema.parse(JSON.parse(row.tags));
  }
  if (table === "flashcards")
    z.object({
      repetitions: z.number().int().nonnegative(),
      ease_factor: z.number().min(1.3),
      interval_days: z.number().int().nonnegative(),
      next_review_at: z.string().datetime(),
      version: z.number().int().nonnegative(),
    }).parse(row);
}

export async function restoreData(input: unknown, db: Store) {
  const data = z
    .object({
      format: z.literal("arch90-sqlite-v1"),
      tables: z.record(z.string(), z.array(snapshotRow)),
    })
    .parse(input);
  if (
    exportTables.some((t) => !data.tables[t]) ||
    Object.keys(data.tables).some(
      (t) => !exportTables.includes(t as (typeof exportTables)[number]),
    )
  )
    throw new InputError(
      "Snapshot tables do not match this application version.",
    );
  return db.write((query) =>
    restoreSnapshotRows(query, (table) => data.tables[table]),
  );
}

export async function restoreSnapshotRows(
  db: Query,
  rowsFor: (table: SnapshotTable) => Iterable<unknown> | AsyncIterable<unknown>,
  finish?: () => Promise<void>,
) {
  await db.run(
    "CREATE TABLE IF NOT EXISTS restore_backups (id TEXT PRIMARY KEY, created_at TEXT NOT NULL)",
  );
  await db.run(
    "CREATE TABLE IF NOT EXISTS restore_backup_rows (backup_id TEXT NOT NULL REFERENCES restore_backups(id), table_name TEXT NOT NULL, position INTEGER NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(backup_id, table_name, position))",
  );
  const backupId = randomUUID();
  await db.run(
    "INSERT INTO restore_backups VALUES (?,?)",
    backupId,
    timestamp(),
  );
  for (const table of exportTables) {
    const columns = await tableColumns(db, table);
    const jsonFields = columns
      .map((column) => `'${column}', "${column}"`)
      .join(",");
    await db.run(
      `INSERT INTO restore_backup_rows SELECT ?, ?, row_number() OVER (), json_object(${jsonFields}) FROM ${table}`,
      backupId,
      table,
    );
  }
  for (const table of [...exportTables].reverse())
    await db.run(`DELETE FROM ${table}`);
  for (const table of exportTables) {
    const columns = await tableColumns(db, table);
    let batch: (string | number | null)[][] = [];
    let bytes = 0;
    async function flush() {
      if (!batch.length) return;
      const values = "(" + columns.map(() => "?").join(",") + ")";
      await db.run(
        `INSERT INTO ${table} (${columns.map((c) => '"' + c + '"').join(",")}) VALUES ${batch.map(() => values).join(",")}`,
        ...batch.flat(),
      );
      batch = [];
      bytes = 0;
    }
    for await (const input of rowsFor(table)) {
      const row = snapshotRow.parse(input);
      validateSnapshotRow(table, row);
      if (
        Object.keys(row).length !== columns.length ||
        columns.some((c) => !Object.hasOwn(row, c))
      )
        throw new InputError("Invalid columns in " + table);
      const values = columns.map((column) => row[column]);
      const rowBytes = Buffer.byteLength(JSON.stringify(values));
      if (
        bytes + rowBytes > 256 * 1024 ||
        (batch.length + 1) * columns.length > 900
      )
        await flush();
      batch.push(values);
      bytes += rowBytes;
    }
    await flush();
  }
  await finish?.();
  const settings = (await db.get("SELECT payload FROM settings WHERE id=1")) as
    { payload: string } | undefined;
  if (!settings) throw new InputError("Missing study settings");
  settingsSchema.parse(JSON.parse(settings.payload));
  if ((await db.all("PRAGMA foreign_key_check")).length)
    throw new InputError("Snapshot contains broken references");
  for (const category of categories) {
    if (!(await db.get("SELECT id FROM categories WHERE id=?", category.id)))
      throw new InputError("Missing categories");
  }
  await activity(
    db,
    "restore",
    "snapshot",
    "Restored a full SQLite snapshot; prior application rows backed up in SQLite",
  );
  return { ok: true, backupId };
}

async function tableColumns(db: Query, table: (typeof exportTables)[number]) {
  return (await db.all(`PRAGMA table_info(${table})`)).map((column) =>
    String(column.name),
  );
}

export function exportRestoreBackup(store: Store, id?: string) {
  return store.read(async (db) => {
    const exists = await db.get(
      "SELECT name FROM sqlite_schema WHERE name='restore_backups'",
    );
    if (!exists) throw new InputError("No restore backup is available.", 404);
    const backup = id
      ? await db.get("SELECT * FROM restore_backups WHERE id=?", id)
      : await db.get(
          "SELECT * FROM restore_backups ORDER BY created_at DESC LIMIT 1",
        );
    if (!backup) throw new InputError("No restore backup is available.", 404);
    const tables: Record<string, unknown[]> = {};
    for (const table of exportTables) {
      const rows = await db.all(
        "SELECT payload FROM restore_backup_rows WHERE backup_id=? AND table_name=? ORDER BY position",
        String(backup.id),
        table,
      );
      tables[table] = rows.map((row) => JSON.parse(String(row.payload)));
    }
    return {
      format: "arch90-sqlite-v1",
      exported_at: backup.created_at,
      tables,
    };
  });
}
