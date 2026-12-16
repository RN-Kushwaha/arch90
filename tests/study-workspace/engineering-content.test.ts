import { test } from "node:test";
import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { initialize } from "@/lib/db/sqlite";
import { localStore } from "@/lib/db/store";
import { searchQuestions } from "@/features/knowledge-bank/questions";
import { subjects } from "@/features/subjects/catalog";
import { loadEngineeringPack } from "../../scripts/curriculum/load-engineering-pack";
import { modules, packId } from "../../scripts/curriculum/packs/engineering-interviews-v1";

test("engineering pack loads searchable content into an empty database and preserves progress on repeat", async () => {
  const db = initialize(new Database(":memory:"));
  try {
    const store = localStore(db);
    assert.deepEqual(await loadEngineeringPack(store), { questions: 40, flashcards: 40, topics: 40, guides: 8, questionnaires: 4 });
    for (const category of ["node", "react", "aws", "leadership"]) {
      assert.equal((await store.read(q => searchQuestions(q, "", packId, category))).length, 10);
      assert.equal(modules.filter(m => m.category === category).flatMap(m => m.drills).filter(q => q.mode === "recall").length, 5);
    }
    assert.equal((await store.read(q => searchQuestions(q, "backpressure", packId, "node"))).length > 0, true);
    const catalog = await store.read(subjects);
    assert.equal(catalog.length, 7);
    for (const name of ["Node.js", "React", "AWS", "Leadership"]) {
      assert.equal(catalog.find(subject => subject.name === name)?.guides.length, 2);
    }
    const { id } = db.prepare("SELECT id FROM questions ORDER BY id LIMIT 1").get() as { id: string };
    db.prepare("UPDATE flashcards SET repetitions=3,interval_days=12,version=4,next_review_at='2030-01-01T00:00:00.000Z' WHERE question_id=?").run(id);
    db.prepare("UPDATE topics SET completed=1,notes='My learning notes',version=2 WHERE id=?").run(id);
    db.prepare("UPDATE questions SET answer='My revised answer' WHERE id=?").run(id);
    const guide = db.prepare("SELECT id FROM materials WHERE kind='guide' LIMIT 1").get() as { id: string };
    db.prepare("UPDATE materials SET content='User-edited guide',version=2 WHERE id=?").run(guide.id);
    assert.deepEqual(await loadEngineeringPack(store), { questions: 0, flashcards: 0, topics: 0, guides: 0, questionnaires: 0 });
    assert.deepEqual(db.prepare("SELECT repetitions,interval_days,version,next_review_at FROM flashcards WHERE question_id=?").get(id), { repetitions: 3, interval_days: 12, version: 4, next_review_at: "2030-01-01T00:00:00.000Z" });
    assert.deepEqual(db.prepare("SELECT completed,notes,version FROM topics WHERE id=?").get(id), { completed: 1, notes: "My learning notes", version: 2 });
    assert.equal((db.prepare("SELECT answer FROM questions WHERE id=?").get(id) as { answer: string }).answer, "My revised answer");
    assert.equal((db.prepare("SELECT content FROM materials WHERE id=?").get(guide.id) as { content: string }).content, "User-edited guide");
    assert.deepEqual(db.pragma("foreign_key_check"), []);
  } finally { db.close(); }
});
