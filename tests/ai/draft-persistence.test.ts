import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { createClient } from "@libsql/client";
import Database from "better-sqlite3";
import { createStudyFixture } from "../database/seeded-study-fixture";
import { execute } from "@/features/study-workspace/mutations";
import { getSavedAiDraft } from "@/features/ai/drafts";
import { hostedStore } from "@/lib/db/store";

function initializeFile(path: string) {
  createStudyFixture(new Database(path)).close();
}
test("one persistent draft key produces one study item across clients and destination changes", async () => {
  const dir = mkdtempSync(join(tmpdir(), "arch90-draft-"));
  const path = join(dir, "draft.sqlite");
  initializeFile(path);
  const client = createClient({ url: pathToFileURL(path).href });
  try {
    const store = hostedStore(client);
    const key = "chat:fixture:turn:0";
    const input = {
      action: "ai-save",
      request_id: randomUUID(),
      draft_key: key,
      kind: "flashcard",
      category_id: "node",
      title: "Why should queues be bounded?",
      content: "Keep the service within its memory budget.",
    };
    assert.equal(await getSavedAiDraft(store, key), null);
    const saved = (await execute(input, store)) as { id: string; kind: string };
    const reopened = hostedStore(client);
    assert.deepEqual(await getSavedAiDraft(reopened, key), {
      id: saved.id,
      kind: "flashcard",
    });
    assert.deepEqual(
      await execute(
        { ...input, kind: "checklist", request_id: randomUUID() },
        reopened,
      ),
      { id: saved.id, kind: "flashcard", duplicate: true },
    );
    assert.equal(
      (
        await client.execute({
          sql: "SELECT count(*) AS n FROM flashcards WHERE question_id=?",
          args: [saved.id],
        })
      ).rows[0].n,
      1,
    );
    assert.equal(
      (
        await client.execute({
          sql: "SELECT count(*) AS n FROM topics WHERE id=?",
          args: [saved.id],
        })
      ).rows[0].n,
      0,
    );
  } finally {
    client.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
