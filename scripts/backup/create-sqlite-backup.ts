import "dotenv/config";
import Database from "better-sqlite3";
import { databasePath } from "@/lib/db/sqlite";
import { chmodSync, mkdirSync } from "node:fs";
import path from "node:path";

async function main() {
  const source = databasePath();
  const db = new Database(source, { readonly: true, fileMustExist: true });
  try {
    const dir = path.join(path.dirname(source), "backups");
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const target = path.join(
      dir,
      `arch90-${new Date().toISOString().replace(/[:.]/g, "-")}.sqlite`,
    );
    await db.backup(target);
    chmodSync(target, 0o600);
    const backup = new Database(target, {
      readonly: true,
      fileMustExist: true,
    });
    try {
      if (
        backup.pragma("integrity_check", { simple: true }) !== "ok" ||
        (backup.pragma("foreign_key_check") as unknown[]).length
      )
        throw new Error("Backup failed SQLite integrity checks.");
    } finally {
      backup.close();
    }
    console.log("Verified SQLite backup:", target);
  } finally {
    db.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
