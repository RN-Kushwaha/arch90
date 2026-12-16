import {
  chmodSync,
  createReadStream,
  linkSync,
  mkdtempSync,
  rmSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import Database from "better-sqlite3";
import { initialize } from "@/lib/db/sqlite";
import { restoreSnapshotBytes } from "@/features/backup/snapshot-stream";
import { localStore } from "@/lib/db/store";

export async function restoreToNewFile(input: string, target: string) {
  const output = resolve(target);
  const scratch = mkdtempSync(join(dirname(output), ".arch90-restore-"));
  const file = join(scratch, "backup.sqlite");
  try {
    const db = new Database(file);
    const stream = createReadStream(input);
    try {
      initialize(db);
      await localStore(db).write((query) =>
        restoreSnapshotBytes(query, stream),
      );
      if (
        db.pragma("integrity_check", { simple: true }) !== "ok" ||
        (db.pragma("foreign_key_check") as unknown[]).length
      )
        throw new Error("Restored database failed integrity checks.");
    } finally {
      stream.destroy();
      db.close();
    }
    chmodSync(file, 0o600);
    // Atomically publish the verified file without replacing an existing database.
    linkSync(file, output);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
