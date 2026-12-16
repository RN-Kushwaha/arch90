import Database from "better-sqlite3";
import { initialize, timestamp, type DB } from "@/lib/db/sqlite";
import { seedStudyContent } from "./seed-data/import-starter-content";
import { modules, packId } from "./packs/engineering-interviews-v1";

type Row = Record<string, unknown>;
const same = (a: Row, b: Row, columns: string[]) => columns.every(key => a[key] === b[key]);

/** Remove only records that still equal the bundled starter data. */
export function cleanStarterContent(db: DB) {
  const baseline = initialize(new Database(":memory:"));
  try {
    seedStudyContent(baseline);
    return db.transaction(() => {
      const removed = { questions: 0, flashcards: 0, topics: 0, materials: 0, archiveRecords: 0 };
      const preservedMaterials = new Set<string>();
      function collect(value: unknown) {
        if (typeof value === "string") preservedMaterials.add(value);
        else if (Array.isArray(value)) value.forEach(collect);
        else if (value && typeof value === "object") Object.values(value).forEach(collect);
      }
      // Saved bookshelf selections and other tool state may refer to starter IDs.
      for (const row of db.prepare("SELECT content FROM materials WHERE kind='tool-state'").all() as Row[]) {
        try { collect(JSON.parse(String(row.content))); } catch { /* Preserve the tool state itself. */ }
      }
      const topicColumns = ["category_id", "title", "priority", "completed", "notes", "due_at", "source", "tags", "version"];
      for (const row of baseline.prepare("SELECT * FROM topics").all() as Row[]) {
        const current = db.prepare("SELECT * FROM topics WHERE id=?").get(row.id) as Row | undefined;
        if (current && same(current, row, topicColumns)) removed.topics += db.prepare("DELETE FROM topics WHERE id=?").run(row.id).changes;
      }
      const questionColumns = ["category_id", "question", "answer", "tradeoffs", "failure_modes", "rubric", "tags", "source", "revision_priority"];
      for (const row of baseline.prepare("SELECT * FROM questions").all() as Row[]) {
        const current = db.prepare("SELECT * FROM questions WHERE id=?").get(row.id) as Row | undefined;
        if (!current || !same(current, row, questionColumns)) continue;
        if (db.prepare("SELECT 1 FROM mock_items WHERE question_id=?").get(row.id)) continue;
        if (db.prepare("SELECT 1 FROM flashcards f WHERE question_id=? AND (repetitions<>0 OR version<>0 OR interval_days<>0 OR ease_factor<>2.5 OR next_review_at<>(SELECT created_at FROM questions WHERE id=f.question_id) OR EXISTS(SELECT 1 FROM reviews r WHERE r.card_id=f.id))").get(row.id)) continue;
        removed.flashcards += db.prepare("DELETE FROM flashcards WHERE question_id=?").run(row.id).changes;
        removed.questions += db.prepare("DELETE FROM questions WHERE id=?").run(row.id).changes;
      }
      for (const row of baseline.prepare("SELECT * FROM materials").all() as Row[]) {
        const current = db.prepare("SELECT * FROM materials WHERE id=?").get(row.id) as Row | undefined;
        if (!current || preservedMaterials.has(String(row.id)) || !same(current, row, ["kind", "title", "category_id", "content", "source", "version"])) continue;
        if (db.prepare("SELECT 1 FROM material_versions WHERE material_id=?").get(row.id)) continue;
        if (row.kind === "guide" && db.prepare("SELECT 1 FROM topics WHERE source=?").get("legacy-guide:" + String(row.id).slice(6))) continue;
        removed.materials += db.prepare("DELETE FROM materials WHERE id=?").run(row.id).changes;
      }
      // The source archive remains in Git and the pre-cleanup backup. Compare
      // values so additional imports or altered provenance are never discarded.
      for (const [table, key, columns] of [
        ["legacy_records", "id", ["import_id", "record_key", "payload"]],
        ["legacy_sources", "path", ["encoding", "content"]],
        ["legacy_commits", "sha", ["date", "author", "message"]],
      ] as const) {
        for (const row of baseline.prepare(`SELECT * FROM ${table}`).all() as Row[]) {
          const current = db.prepare(`SELECT * FROM ${table} WHERE ${key}=?`).get(row[key]) as Row | undefined;
          if (current && same(current, row, [...columns])) removed.archiveRecords += db.prepare(`DELETE FROM ${table} WHERE ${key}=?`).run(row[key]).changes;
        }
      }
      // Repair the existing pack's subject grouping without changing lessons.
      const names = { node: "Node.js", react: "React", aws: "AWS", leadership: "Leadership", programming: "Programming" };
      for (const module of modules) {
        db.prepare("UPDATE materials SET content=json_set(content,'$.subject',?),version=version+1,updated_at=? WHERE id=? AND json_valid(content) AND json_extract(content,'$.subject') IS NULL").run(
          names[module.category], timestamp(), `guide-${packId}-${module.slug}`,
        );
      }
      if ((db.pragma("foreign_key_check") as unknown[]).length) throw new Error("Cleanup would break database references.");
      return removed;
    }).immediate();
  } finally { baseline.close(); }
}
