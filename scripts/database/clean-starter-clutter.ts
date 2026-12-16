import "dotenv/config";
import Database from "better-sqlite3";
import path from "node:path";
import { mkdirSync, chmodSync } from "node:fs";
import { databasePath } from "@/lib/db/sqlite";
import { isHosted } from "@/lib/db/store";
import { cleanStarterContent } from "../curriculum/clean-starter-content";

async function main() {
  if (isHosted()) throw new Error("This cleanup is local-only. Unset hosted variables and clean a verified local copy.");
  const db = new Database(databasePath(), { fileMustExist: true });
  try {
    db.pragma("foreign_keys=ON");
    db.pragma("busy_timeout=5000");
    if (db.pragma("integrity_check", { simple: true }) !== "ok") throw new Error("Database integrity check failed before cleanup.");
    const directory = path.join(path.dirname(databasePath()), "backups");
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    const backup = path.join(directory, `before-cleanup-${Date.now()}.sqlite`);
    await db.backup(backup);
    chmodSync(backup, 0o600);
    const copy = new Database(backup, { readonly: true });
    try {
      if (copy.pragma("integrity_check", { simple: true }) !== "ok" || (copy.pragma("foreign_key_check") as unknown[]).length) throw new Error("Backup verification failed.");
    } finally { copy.close(); }
    console.log("Verified backup:", backup);
    console.log("Removed:", cleanStarterContent(db));
    db.exec("INSERT INTO questions_fts(questions_fts) VALUES ('optimize')");
    db.exec("VACUUM");
    if (db.pragma("integrity_check", { simple: true }) !== "ok") throw new Error("Post-cleanup integrity check failed.");
  } finally { db.close(); }
}
main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
