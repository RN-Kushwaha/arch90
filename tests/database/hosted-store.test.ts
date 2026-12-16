import { randomUUID } from "node:crypto";
import {
  streamSnapshot,
  restoreStreamedSnapshot,
} from "@/features/backup/snapshot-stream";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import Database from "better-sqlite3";
import { createClient } from "@libsql/client";
import { createStudyFixture } from "./seeded-study-fixture";
import { execute } from "@/features/study-workspace/mutations";
import { exportData, exportRestoreBackup, restoreData } from "@/features/backup/snapshots";
import { getSnapshot } from "@/features/study-workspace/snapshot";
import { mockDetail } from "@/features/mock-interviews/mocks";
import { searchQuestions } from "@/features/knowledge-bank/questions";
import { hostedStore, type Store } from "@/lib/db/store";
import { readUpload, storePart } from "@/features/file-uploads/chunks";
import { chunkSize } from "@/features/file-uploads/limits";

test("libSQL opens a SQLite backup and preserves writes, FTS, and atomic restores", async () => {
  const dir = mkdtempSync(join(tmpdir(), "arch90-libsql-"));
  const seed = createStudyFixture(new Database(":memory:"));
  const file = join(dir, "copy.sqlite");
  await seed.backup(file);
  seed.close();
  const client = createClient({ url: pathToFileURL(file).href });
  const store = hostedStore(client);
  try {
    const first = await getSnapshot(store);
    const dashboard = await getSnapshot(
      store,
      new Date(first.now),
      true,
      "dashboard",
    );
    assert.deepEqual(dashboard.plan, first.plan);
    assert.equal(dashboard.dueCount, first.dueCount);
    assert.deepEqual(dashboard.questions, []);
    assert.deepEqual(dashboard.cards, []);
    assert.deepEqual(dashboard.materials, []);
    const knowledge = await getSnapshot(
      store,
      new Date(first.now),
      true,
      "knowledge",
    );
    assert.deepEqual(knowledge.questions, first.questions);
    assert.deepEqual(knowledge.materials, []);
    const topic = first.topics[0];
    await execute(
      {
        action: "topic",
        id: topic.id,
        version: topic.version,
        completed: true,
        priority: topic.priority,
        notes: "Persist via libSQL",
        due_at: topic.due_at,
      },
      store,
    );
    assert.ok(
      (await store.read((db) => searchQuestions(db, "stampede"))).length > 0,
    );
    const current = await exportData(store);
    const invalid = structuredClone(current);
    invalid.tables.topics[0].category_id = "missing";
    await assert.rejects(() => restoreData(invalid, store));
    assert.deepEqual((await exportData(store)).tables, current.tables);
    const restored = await restoreData(current, store);
    assert.deepEqual(
      (await exportRestoreBackup(store, restored.backupId)).tables,
      current.tables,
    );

    const id = "030c1aea-a693-4f5e-88b1-8bc6b75c630c";
    const payload = Buffer.alloc(chunkSize + 7, 254);
    await storePart(
      store,
      id,
      0,
      payload.length,
      payload.subarray(0, chunkSize),
    );
    await assert.rejects(
      () => readUpload(store, id, payload.length),
      /incomplete/,
    );
    await storePart(store, id, 1, payload.length, payload.subarray(chunkSize));
    assert.deepEqual(await readUpload(store, id, payload.length), payload);
  } finally {
    client.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("maximum-size low-scoring mock uses a bounded number of libSQL statements", async () => {
  const dir = mkdtempSync(join(tmpdir(), "arch90-libsql-mock-"));
  const seed = createStudyFixture(new Database(":memory:"));
  const file = join(dir, "mock.sqlite");
  await seed.backup(file);
  seed.close();
  const client = createClient({ url: pathToFileURL(file).href });
  const store = hostedStore(client);
  let writeStatements = 0;
  const counted: Store = {
    read: store.read,
    write: (work) => store.write((db) => work({
      get: (...args) => { writeStatements++; return db.get(...args); },
      all: (...args) => { writeStatements++; return db.all(...args); },
      run: (...args) => { writeStatements++; return db.run(...args); },
    })),
  };
  try {
    const now = new Date();
    const { id } = (await execute({ action: "mock-start", count: 32, minutes: 30 }, counted, now)) as { id: string };
    assert.ok(writeStatements <= 8, `Mock creation used ${writeStatements} statements`);
    const mock = await mockDetail(store, id);
    assert.equal(mock.items.length, 32);
    writeStatements = 0;
    await execute({
      action: "mock-save", id, version: mock.version, submit: true,
      items: mock.items.map(({ question_id }) => ({ question_id, response: "An answer", self_score: 1 })),
    }, counted, now);
    assert.ok(writeStatements <= 7, `Mock submission used ${writeStatements} statements`);
    assert.equal((await mockDetail(store, id)).score, 20);
    const missed = new Set(mock.items.map((item) => item.question_id));
    const cards = (await getSnapshot(store)).cards.filter((card) => missed.has(card.id));
    assert.equal(cards.length, 32);
    assert.ok(cards.every((card) => card.next_review_at === now.toISOString()));
  } finally {
    client.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("streamed backups round-trip PDF bytes and reject truncation atomically", async () => {
  const dir = mkdtempSync(join(tmpdir(), "arch90-snapshot-"));
  const file = join(dir, "copy.sqlite");
  const fixture = createStudyFixture(new Database(file));
  const id = "backup-pdf-test";
  const fileUrl = "/api/pdf?id=" + id;
  const pdfBase64 = Buffer.concat([
    Buffer.from("%PDF-1.7"),
    Buffer.alloc(chunkSize + 5),
  ]).toString("base64");
  const original = JSON.stringify({ fileUrl, pdfBase64, lastPage: 1 });
  fixture
    .prepare(
      "INSERT INTO materials (id,kind,title,category_id,content,source,updated_at) VALUES (?,?,?,?,?,?,?)",
    )
    .run(
      id,
      "book",
      "PDF snapshot",
      "aws",
      original,
      "test",
      new Date().toISOString(),
    );
  fixture
    .prepare(
      "INSERT INTO material_versions (material_id,content,title,created_at) VALUES (?,?,?,?)",
    )
    .run(id, original, "PDF snapshot", new Date().toISOString());
  fixture.close();
  const client = createClient({ url: pathToFileURL(file).href });
  const store = hostedStore(client);
  try {
    await execute({ action: "media-progress", id, version: 0, page: 2 }, store);
    const before = await exportData(store);
    const versions = before.tables.material_versions.filter(
      (row) => row.material_id === id,
    );
    assert.equal(versions.length, 2);
    assert.ok(
      versions.every(
        (row) => JSON.parse(String(row.content)).fileUrl === fileUrl,
      ),
    );
    assert.ok(
      versions.every(
        (row) => JSON.parse(String(row.content)).pdfBase64 === undefined,
      ),
    );
    const oldFormat = await new Response(
      streamSnapshot(store, undefined, "json"),
    ).json();
    assert.deepEqual(oldFormat.tables, before.tables);
    const bytes = Buffer.from(
      await new Response(streamSnapshot(store)).arrayBuffer(),
    );
    async function stage(key: string, data: Buffer) {
      for (let offset = 0; offset < data.length; offset += chunkSize)
        await storePart(
          store,
          key,
          offset / chunkSize,
          data.length,
          data.subarray(offset, offset + chunkSize),
        );
    }
    const bad = randomUUID();
    await stage(bad, bytes.subarray(0, -10));
    await assert.rejects(() => restoreStreamedSnapshot(store, bad));
    assert.deepEqual((await exportData(store)).tables, before.tables);
    const good = randomUUID();
    await stage(good, bytes);
    await restoreStreamedSnapshot(store, good);
    const active = (await exportData(store)).tables.materials.find(
      (item) => item.id === id,
    );
    assert.equal(JSON.parse(String(active?.content)).pdfBase64, pdfBase64);
    assert.equal(JSON.parse(String(active?.content)).lastPage, 2);
  } finally {
    client.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
