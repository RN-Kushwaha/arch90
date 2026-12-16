import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { test } from "node:test";
import Database from "better-sqlite3";
import { createStudyFixture } from "../database/seeded-study-fixture";
import { execute } from "@/features/study-workspace/mutations";
import { exportData, restoreData } from "@/features/backup/snapshots";
import { localStore } from "@/lib/db/store";
import { appendTurn, assessmentForAI, contextFor, getChat, listChats, newChat } from "@/features/ai/study-data";

test("old and new conversations persist independently through a SQLite backup", async () => {
  const db = createStudyFixture(new Database(":memory:"));
  const copy = createStudyFixture(new Database(":memory:"));
  try {
    const store = localStore(db);
    const previous = [
      { role: "user" as const, content: "How would Redis fit this design?" },
      { role: "assistant" as const, content: "Compare limits at the edge and Redis." },
    ];
    await execute({ action: "tool-state", key: "ai-chat", version: -1, content: JSON.stringify(previous) }, store);
    const fresh = await newChat(store, randomUUID());
    const input = { id: fresh.id, version: 0, requestId: randomUUID(), prompt: "Explain Node backpressure",
      reply: { role: "assistant" as const, content: "Start with bounded buffers and a slow consumer." } };
    await appendTurn(store, input);
    assert.equal((await appendTurn(store, input)).messages.length, 2);
    await assert.rejects(() => appendTurn(store, { ...input, requestId: randomUUID() }), /changed/);
    assert.deepEqual((await getChat(store, "tool-state-ai-chat")).messages, previous);
    const context = contextFor((await getChat(store, fresh.id)).messages);
    assert.deepEqual(context.map(item => item.role), ["user", "model"]);
    assert.equal(context[0].content[0].text, input.prompt);
    await restoreData(await exportData(store), localStore(copy));
    assert.equal((await listChats(localStore(copy))).length, 2);
  } finally { db.close(); copy.close(); }
});

test("assessment excludes unrated skills and approved AI drafts enter the existing queues once", async () => {
  const db = createStudyFixture(new Database(":memory:"));
  try {
    const store = localStore(db);
    const row = db.prepare("SELECT content FROM materials WHERE kind='guide' LIMIT 1").get() as { content: string };
    const [skill] = JSON.parse(row.content).skills;
    await execute({ action: "tool-state", key: "assessment", version: -1, content: JSON.stringify({ [skill.id]: 2 }) }, store);
    assert.ok((await assessmentForAI(store)).some(item => item.skill === skill.name && item.rating === 2));
    const base = { action: "ai-save", request_id: randomUUID(), category_id: "node",
      title: "When should a Node stream pause a producer?", content: "Pause when high water marks indicate backpressure." };
    await execute({ ...base, kind: "flashcard" }, store);
    await execute({ ...base, kind: "flashcard" }, store);
    await execute({ ...base, request_id: randomUUID(), kind: "checklist" }, store);
    assert.equal((db.prepare("SELECT count(*) AS n FROM flashcards WHERE question_id LIKE 'ai:%'").get() as { n: number }).n, 1);
    assert.equal((db.prepare("SELECT count(*) AS n FROM topics WHERE source='ai-reviewed' AND completed=0").get() as { n: number }).n, 1);
  } finally { db.close(); }
});
