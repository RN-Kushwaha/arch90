import { test } from "node:test";
import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { initialize } from "@/lib/db/sqlite";
import { localStore } from "@/lib/db/store";
import { seedStudyContent } from "../../scripts/curriculum/seed-data/import-starter-content";
import { loadEngineeringPack } from "../../scripts/curriculum/load-engineering-pack";
import { cleanStarterContent } from "../../scripts/curriculum/clean-starter-content";

test("starter cleanup preserves edited work, schedules, mock references, saved selections and the new pack", async () => {
  const db = initialize(new Database(":memory:"));
  try {
    seedStudyContent(db);
    await loadEngineeringPack(localStore(db));
    db.prepare("UPDATE questions SET answer='My own answer' WHERE id='scenario-2'").run();
    db.prepare("UPDATE flashcards SET next_review_at='2030-01-01T00:00:00.000Z' WHERE question_id='scenario-3'").run();
    const topic = db.prepare("SELECT id FROM topics WHERE source LIKE 'legacy-guide:%' LIMIT 1").get() as { id: string };
    db.prepare("UPDATE topics SET completed=1,version=1,notes='Personal notes' WHERE id=?").run(topic.id);
    const document = db.prepare("SELECT id FROM materials WHERE kind='document' LIMIT 1").get() as { id: string };
    db.prepare("UPDATE materials SET content='My edited document',version=1 WHERE id=?").run(document.id);
    const book = db.prepare("SELECT id FROM materials WHERE kind='book' LIMIT 1").get() as { id: string };
    db.prepare("INSERT INTO materials(id,kind,title,category_id,content,source,updated_at) VALUES ('tool-state-bookshelf','tool-state','Bookshelf','aws',?,'personal','2026-01-01')").run(JSON.stringify([book.id]));
    db.prepare("INSERT INTO mocks(id,started_at,expires_at) VALUES ('keep-mock','2026-01-01','2026-01-02')").run();
    db.exec("INSERT INTO mock_items(mock_id,position,question_id,category_id,prompt,answer,tradeoffs,failure_modes,rubric,tags) SELECT 'keep-mock',0,id,category_id,question,answer,tradeoffs,failure_modes,rubric,tags FROM questions WHERE id='scenario-1'");
    const removed = cleanStarterContent(db);
    assert.ok(removed.questions > 0 && removed.materials > 0 && removed.archiveRecords > 0);
    for (const id of ['scenario-1','scenario-2','scenario-3']) assert.ok(db.prepare('SELECT id FROM questions WHERE id=?').get(id));
    assert.equal((db.prepare("SELECT count(*) n FROM questions WHERE id LIKE 'engineering-interviews-v1-%'").get() as { n: number }).n, 40);
    assert.equal((db.prepare("SELECT count(*) n FROM materials WHERE id LIKE 'guide-engineering-interviews-v1-%'").get() as { n: number }).n, 8);
    assert.deepEqual(db.prepare('SELECT completed,notes FROM topics WHERE id=?').get(topic.id), { completed: 1, notes: 'Personal notes' });
    assert.equal((db.prepare('SELECT content FROM materials WHERE id=?').get(document.id) as { content: string }).content, 'My edited document');
    assert.ok(db.prepare('SELECT id FROM materials WHERE id=?').get(book.id));
    assert.equal((db.prepare('SELECT count(*) n FROM mock_items').get() as { n: number }).n, 1);
    assert.equal((db.prepare('SELECT count(*) n FROM legacy_sources').get() as { n: number }).n, 0);
    assert.equal(seedStudyContent(db), 0); // Keep the import marker; don't reintroduce clutter.
    assert.deepEqual(cleanStarterContent(db), { questions: 0, flashcards: 0, topics: 0, materials: 0, archiveRecords: 0 });
    assert.deepEqual(db.pragma('foreign_key_check'), []);
    assert.equal(db.pragma('integrity_check', { simple: true }), 'ok');
  } finally { db.close(); }
});
