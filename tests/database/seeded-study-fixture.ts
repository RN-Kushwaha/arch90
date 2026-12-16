import { initialize, type DB } from "@/lib/db/sqlite";
import { seedStudyContent } from "../../scripts/curriculum/seed-data/import-starter-content";

export function createStudyFixture(db: DB) {
  initialize(db);
  seedStudyContent(db);
  return db;
}
