import "dotenv/config";
import { getDB } from "@/lib/db/sqlite";
const db = getDB();
for (const table of [
  "topics",
  "questions",
  "flashcards",
  "materials",
  "legacy_sources",
  "legacy_commits",
  "imports",
])
  console.log(
    table,
    (
      db.prepare(`SELECT count(*) AS count FROM ${table}`).get() as {
        count: number;
      }
    ).count,
  );
console.log(
  "Integrity:",
  db.pragma("integrity_check"),
  "Foreign keys:",
  db.pragma("foreign_key_check"),
);
db.close();
