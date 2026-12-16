import "dotenv/config";
import { databasePath, getDB } from "@/lib/db/sqlite";
import { isHosted } from "@/lib/db/store";
import { seedStudyContent } from "./seed-data/import-starter-content";

if (isHosted()) {
  throw new Error("Seed a local SQLite file before importing it into a new Turso database.");
}

const db = getDB();
try {
  const count = seedStudyContent(db);
  console.log(count
    ? `Seeded ${count} study records in ${databasePath()}`
    : `Study content already seeded in ${databasePath()}`);
} finally {
  db.close();
}
