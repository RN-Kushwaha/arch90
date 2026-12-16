import { createHash, randomUUID } from "node:crypto";
import type { DB } from "@/lib/db/sqlite";
import { exportTables } from "@/features/backup/snapshots";
import type { Store } from "@/lib/db/store";

export async function verifyHostedSnapshot(
  local: DB,
  store: Store,
  log: (message: string) => void = console.log,
) {
  return store.read(async (db) => {
    const failures: string[] = [];
    const schemaQuery =
      "SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' ORDER BY type,name";
    const localSchema = local.prepare(schemaQuery).all();
    const remoteSchema = await db.all(schemaQuery);
    const remoteByName = new Map(remoteSchema.map((row) => [row.name, row]));
    for (const row of localSchema as {
      type: string;
      name: string;
      tbl_name: string;
      sql: string | null;
    }[]) {
      const match = remoteByName.get(row.name);
      if (
        !match ||
        row.type !== match.type ||
        row.tbl_name !== match.tbl_name ||
        row.sql?.trim() !==
          (match.sql == null ? undefined : String(match.sql).trim())
      )
        failures.push("schema:" + row.name);
      remoteByName.delete(row.name);
    }
    for (const extra of remoteByName.keys())
      failures.push("unexpected schema:" + String(extra));
    for (const table of ["migrations", ...exportTables]) {
      const columns = (
        local.prepare(`PRAGMA table_info(${table})`).all() as {
          name: string;
        }[]
      ).map((x) => x.name);
      const order = columns
        .map((c) => '"' + c.replaceAll('"', '""') + '"')
        .join(",");
      const localHash = createHash("sha256");
      const remoteHash = createHash("sha256");
      const pageSize = [
        "materials",
        "material_versions",
        "legacy_sources",
        "legacy_records",
      ].includes(table)
        ? 1
        : 16;
      const read = `SELECT * FROM "${table}" ORDER BY ${order} LIMIT ${pageSize} OFFSET ?`;
      const localPage = local.prepare(read);
      let localCount = 0;
      let remoteCount = 0;
      for (let offset = 0; ; offset += pageSize) {
        const rows = localPage.all(offset) as Record<string, unknown>[];
        const other = await db.all(read, offset);
        localCount += rows.length;
        remoteCount += other.length;
        if (!rows.length && !other.length) break;
        for (const row of rows)
          localHash.update(
            JSON.stringify(columns.map((column) => row[column])) + "\n",
          );
        for (const row of other)
          remoteHash.update(
            JSON.stringify(columns.map((column) => row[column])) + "\n",
          );
      }
      const same =
        localCount === remoteCount &&
        localHash.digest("hex") === remoteHash.digest("hex");
      log(
        `${table}: ${localCount} local / ${remoteCount} hosted ${same ? "OK" : "MISMATCH"}`,
      );
      if (!same) failures.push(table);
    }
    if ((await db.all("PRAGMA foreign_key_check")).length)
      failures.push("foreign keys");
    const search =
      "SELECT rowid FROM questions_fts WHERE questions_fts MATCH 'architecture OR latency OR React OR Node' ORDER BY rowid";
    if (
      JSON.stringify(local.prepare(search).all()) !==
      JSON.stringify(await db.all(search))
    )
      failures.push("full-text index");
    if (failures.length)
      throw new Error("Migration verification failed: " + failures.join(", "));
  });
}

// Exercise all FTS triggers using the original hosted connection. Always roll
// back, including when any of the assertions fail.
export async function probeHostedSearch(store: Store) {
  const rolledBack = new Error("Search probe rolled back");
  const id = randomUUID();
  const token = "archprobe" + id.replaceAll("-", "");
  const replacement = token + "update";
  const now = new Date().toISOString();
  try {
    await store.write(async (db) => {
      const search = (term: string) =>
        db.get(
          "SELECT q.id FROM questions_fts JOIN questions q ON q.rowid=questions_fts.rowid WHERE questions_fts MATCH ? AND q.id=?",
          term,
          id,
        );
      await db.run(
        "INSERT INTO questions (id,category_id,question,source,created_at,updated_at) VALUES (?,?,?,?,?,?)",
        id,
        "react",
        token,
        "verification",
        now,
        now,
      );
      if (!(await search(token)))
        throw new Error("Hosted FTS did not index a new question.");
      await db.run(
        "UPDATE questions SET question=? WHERE id=?",
        replacement,
        id,
      );
      if ((await search(token)) || !(await search(replacement)))
        throw new Error("Hosted FTS did not replace the updated text.");
      const row = await db.get("SELECT rowid FROM questions WHERE id=?", id);
      await db.run("DELETE FROM questions WHERE id=?", id);
      if (
        await db.get(
          "SELECT rowid FROM questions_fts WHERE questions_fts MATCH ? AND rowid=?",
          replacement,
          Number(row?.rowid),
        )
      )
        throw new Error("Hosted FTS did not remove the deleted question.");
      throw rolledBack;
    });
  } catch (error) {
    if (error !== rolledBack) throw error;
  }
  if (
    await store.read((db) => db.get("SELECT id FROM questions WHERE id=?", id))
  )
    throw new Error(
      "Hosted search probe unexpectedly persisted a test question.",
    );
}
