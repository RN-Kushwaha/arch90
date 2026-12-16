import { StringDecoder } from "node:string_decoder";
import { exportTables, restoreSnapshotRows, type SnapshotTable } from "@/features/backup/snapshots";
import { InputError } from "@/lib/http/input-error";
import type { Query, Store } from "@/lib/db/store";
import { uploadChunks } from "@/features/file-uploads/chunks";
import { maxSnapshotUpload } from "@/features/file-uploads/limits";

const format = "arch90-sqlite-rows-v2";
const maxRowBytes = 32 * 1024 * 1024;
const heavyTables = new Set([
  "materials",
  "material_versions",
  "legacy_sources",
  "legacy_records",
]);

async function* snapshotRows(
  db: Query,
  table: SnapshotTable,
  backupId?: string,
) {
  let cursor: number | null = null;
  const pageSize = heavyTables.has(table) ? 1 : 32;
  for (;;) {
    const rows: Record<string, unknown>[] = backupId
      ? await db.all(
          "SELECT position AS cursor, payload FROM restore_backup_rows WHERE backup_id=? AND table_name=? AND (? IS NULL OR position>?) ORDER BY position LIMIT ?",
          backupId,
          table,
          cursor,
          cursor,
          pageSize,
        )
      : await db.all(
          `SELECT rowid AS cursor, * FROM "${table}" WHERE (? IS NULL OR rowid>?) ORDER BY rowid LIMIT ?`,
          cursor,
          cursor,
          pageSize,
        );
    for (const { cursor: rowCursor, ...row } of rows) {
      cursor = Number(rowCursor);
      yield backupId ? String(row.payload) : JSON.stringify(row);
    }
    if (rows.length < pageSize) return;
  }
}

export function streamSnapshot(
  store: Store,
  backupId?: string,
  mode: "rows" | "json" = "rows",
) {
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();
  const write = (line: string) => writer.write(encoder.encode(line + "\n"));
  // The writer applies backpressure and rejects if the download is cancelled.
  void store
    .read(async (db) => {
      await write(
        mode === "rows"
          ? JSON.stringify({ format })
          : '{"format":"arch90-sqlite-v1","exported_at":' +
              JSON.stringify(new Date().toISOString()) +
              ',"tables":{',
      );
      for (const [index, table] of exportTables.entries()) {
        await write(
          mode === "rows"
            ? JSON.stringify({ table })
            : (index ? "," : "") + JSON.stringify(table) + ":[",
        );
        let first = true;
        for await (const row of snapshotRows(db, table, backupId)) {
          await write(mode === "json" && !first ? "," + row : row);
          first = false;
        }
        await write(mode === "rows" ? '{"endTable":true}' : "]");
      }
    })
    .then(async () => {
      await write(mode === "rows" ? '{"complete":true}' : "}}");
      await writer.close();
    })
    .catch(async (error) => {
      try {
        await writer.abort(error);
      } catch {
        /* Client has disconnected. */
      }
    });
  return readable;
}

export async function snapshotBackupId(store: Store, id?: string) {
  return store.read(async (db) => {
    const exists = await db.get(
      "SELECT 1 FROM sqlite_schema WHERE name='restore_backups'",
    );
    if (!exists) throw new InputError("No restore backup is available.", 404);
    const row = id
      ? await db.get("SELECT id FROM restore_backups WHERE id=?", id)
      : await db.get(
          "SELECT id FROM restore_backups ORDER BY created_at DESC LIMIT 1",
        );
    if (!row) throw new InputError("No restore backup is available.", 404);
    return String(row.id);
  });
}

async function* snapshotLines(chunks: AsyncIterable<Uint8Array>) {
  const decoder = new StringDecoder("utf8");
  let pieces: string[] = [];
  let length = 0;
  for await (const bytes of chunks) {
    const lines = decoder.write(bytes).split("\n");
    for (const [index, line] of lines.entries()) {
      length += Buffer.byteLength(line);
      if (length > maxRowBytes)
        throw new InputError("A backup row exceeds the size limit.", 413);
      pieces.push(line);
      if (index !== lines.length - 1) {
        yield pieces.join("");
        pieces = [];
        length = 0;
      }
    }
  }
  if (length || decoder.end()) throw new InputError("Incomplete backup.");
}

export async function restoreSnapshotBytes(
  db: Query,
  chunks: AsyncIterable<Uint8Array>,
) {
  const lines = snapshotLines(chunks);
  async function next() {
    const line = await lines.next();
    if (line.done) throw new InputError("Incomplete backup.");
    return JSON.parse(line.value);
  }
  try {
    if ((await next())?.format !== format)
      throw new InputError("Unrecognized backup format.");
    const result = await restoreSnapshotRows(
      db,
      async function* (table) {
        if ((await next())?.table !== table)
          throw new InputError("Backup tables are missing or out of order.");
        for (;;) {
          const row = await next();
          if (row?.endTable === true) return;
          yield row;
        }
      },
      async () => {
        if ((await next())?.complete !== true || !(await lines.next()).done)
          throw new InputError("Invalid backup footer.");
      },
    );
    return result;
  } finally {
    await lines.return(undefined);
  }
}

export function restoreStreamedSnapshot(store: Store, id: string) {
  return store.write(async (db) => {
    async function* bytes() {
      for await (const part of uploadChunks(db, id, maxSnapshotUpload))
        yield part.bytes;
    }
    const result = await restoreSnapshotBytes(db, bytes());
    await db.run("DELETE FROM upload_parts WHERE id=?", id);
    return result;
  });
}
