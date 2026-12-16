import { localStore } from "@/lib/db/store";
import { test } from "node:test";
import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { createStudyFixture } from "../database/seeded-study-fixture";
import { execute } from "@/features/study-workspace/mutations";
import { exportData, restoreData } from "@/features/backup/snapshots";
test("restored tools persist, reject stale writes and survive snapshot restore", async () => {
  const db = createStudyFixture(new Database(":memory:"));
  const first = (await execute(
    {
      action: "tool-state",
      key: "whiteboard",
      version: -1,
      content: JSON.stringify({
        tabs: [{ name: "System design" }],
        activeTabId: "a",
      }),
    },
    localStore(db),
  )) as { version: number };
  assert.equal(first.version, 0);
  await assert.rejects(
    () =>
      execute(
        { action: "tool-state", key: "whiteboard", version: -1, content: "{}" },
        localStore(db),
      ),
    /another tab/,
  );
  await execute(
    {
      action: "tool-state",
      key: "whiteboard",
      version: 0,
      content: JSON.stringify({
        tabs: [{ name: "Revised" }],
        activeTabId: "a",
      }),
    },
    localStore(db),
  );
  const copy = createStudyFixture(new Database(":memory:"));
  await restoreData(await exportData(localStore(db)), localStore(copy));
  const saved = copy
    .prepare("SELECT content FROM materials WHERE id='tool-state-whiteboard'")
    .get() as { content: string };
  assert.equal(JSON.parse(saved.content).tabs[0].name, "Revised");
  assert.equal(
    (
      copy
        .prepare(
          "SELECT count(*) AS n FROM material_versions WHERE material_id='tool-state-whiteboard'",
        )
        .get() as { n: number }
    ).n,
    1,
  );
  db.close();
  copy.close();
});

test("legacy whiteboard imports open in canvas without replacing an existing board", async () => {
  const db = createStudyFixture(new Database(":memory:"));
  const tabs = [
    {
      id: "old-1",
      name: "Existing design",
      objects: [],
      history: [[]],
      historyIndex: 0,
      isSaved: true,
    },
  ];
  await execute(
    {
      action: "import",
      source: "browser export",
      payload: {
        whiteboardTabs: JSON.stringify(tabs),
        whiteboardActiveTab: "old-1",
      },
    },
    localStore(db),
  );
  const read = () =>
    JSON.parse(
      (
        db
          .prepare(
            "SELECT content FROM materials WHERE id='tool-state-whiteboard'",
          )
          .get() as { content: string }
      ).content,
    );
  assert.equal(read().tabs[0].name, "Existing design");
  await execute(
    {
      action: "import",
      source: "another export",
      payload: { whiteboardTabs: [{ ...tabs[0], name: "Different" }] },
    },
    localStore(db),
  );
  assert.equal(read().tabs[0].name, "Existing design");
  db.close();
});

test("videos, book positions and assessments persist with version checks", async () => {
  const db = createStudyFixture(new Database(":memory:"));
  const added = (await execute(
    {
      action: "media-create",
      kind: "video",
      title: "Architecture talk",
      content: JSON.stringify({
        url: "https://www.youtube.com/watch?v=abcdefghijk",
      }),
    },
    localStore(db),
  )) as { id: string };
  assert.ok(db.prepare("SELECT id FROM materials WHERE id=?").get(added.id));
  await assert.rejects(() =>
    execute(
      {
        action: "media-create",
        kind: "video",
        title: "Bad",
        content: JSON.stringify({ url: "https://example.com/" }),
      },
      localStore(db),
    ),
  );
  const book = db
    .prepare("SELECT id,version FROM materials WHERE kind='book' LIMIT 1")
    .get() as { id: string; version: number };
  await execute(
    { action: "media-progress", id: book.id, version: book.version, page: 12 },
    localStore(db),
  );
  await assert.rejects(
    () =>
      execute(
        {
          action: "media-progress",
          id: book.id,
          version: book.version,
          page: 13,
        },
        localStore(db),
      ),
    /another tab/,
  );
  assert.equal(
    JSON.parse(
      (
        db.prepare("SELECT content FROM materials WHERE id=?").get(book.id) as {
          content: string;
        }
      ).content,
    ).lastPage,
    12,
  );
  await execute(
    {
      action: "tool-state",
      key: "assessment",
      version: -1,
      content: JSON.stringify({ react: 4 }),
    },
    localStore(db),
  );
  assert.equal(
    JSON.parse(
      (
        db
          .prepare(
            "SELECT content FROM materials WHERE id='tool-state-assessment'",
          )
          .get() as { content: string }
      ).content,
    ).react,
    4,
  );
  db.close();
});
