import { initialize } from "@/lib/db/sqlite";
import { seedStudyContent } from "../../scripts/curriculum/seed-data/import-starter-content";
import { localStore } from "@/lib/db/store";
import { test } from "node:test";
import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { createStudyFixture } from "../database/seeded-study-fixture";
import { execute } from "@/features/study-workspace/mutations";
import { getSnapshot } from "@/features/study-workspace/snapshot";
import { searchQuestions } from "@/features/knowledge-bank/questions";
import { exportData, restoreData } from "@/features/backup/snapshots";
import { scheduleReview } from "@/features/flashcards/sm2";
import { notify } from "@/features/reminders/local-worker";
import { assessmentForAI } from "@/features/ai/study-data";
import type { MockSaveResult } from "@/features/mock-interviews/types";

test("SM-2 schedules successful repetitions, lapses, and the ease-factor floor", async () => {
  const now = new Date("2026-12-02T10:00:00Z");
  const first = scheduleReview(
    { repetitions: 0, ease_factor: 2.5, interval_days: 0 },
    "good",
    now,
  );
  assert.equal(first.interval_days, 1);
  assert.equal(first.repetitions, 1);
  assert.equal(first.next_review_at, "2026-12-03T10:00:00.000Z");
  const second = scheduleReview(first, "good", now);
  assert.equal(second.interval_days, 6);
  const third = scheduleReview(second, "easy", now);
  assert.equal(third.interval_days, 15);
  assert.equal(third.ease_factor, 2.6);
  const lapse = scheduleReview(third, "again", now);
  assert.equal(lapse.repetitions, 0);
  assert.equal(lapse.interval_days, 1);
  assert.equal(
    scheduleReview(
      { repetitions: 5, ease_factor: 1.3, interval_days: 10 },
      "again",
      now,
    ).ease_factor,
    1.3,
  );
});
test("explicit seeding is repeatable and schema startup creates no study content", async () => {
  const db = initialize(new Database(":memory:"));
  const empty = await getSnapshot(localStore(db));
  assert.deepEqual([empty.topics, empty.questions, empty.guideChapters, empty.imports], [[], [], [], []]);
  assert.equal(seedStudyContent(db), 197);
  const first = await getSnapshot(localStore(db));
  initialize(db);
  assert.equal(seedStudyContent(db), 0);
  const again = await getSnapshot(localStore(db));
  assert.equal(first.topics.length, 88);
  assert.equal(first.questions.length, 77);
  assert.equal(first.cards.length, 36);
  assert.equal(first.legacy.sources, 119);
  assert.equal(first.legacy.commits, 288);
  assert.equal(first.materials.length, 32);
  assert.equal(first.imports[0].record_count, 197);
  assert.equal(first.imports.length, 1);
  assert.equal(again.questions.length, first.questions.length);
  assert.ok(first.topics.every((t) => !t.completed));
  assert.equal(first.mocks.length, 0);
  assert.equal(first.activity.length, 0);
  assert.deepEqual(db.pragma("foreign_key_check"), []);
  db.close();
});
test("FTS searches answers and failure modes, intersects category and exact tags, tolerates syntax", async () => {
  const db = createStudyFixture(new Database(":memory:"));
  assert.ok(
    (
      await localStore(db).read((query) => searchQuestions(query, "stampede"))
    ).some((q) => q.id === "scenario-21"),
  );
  assert.ok(
    (
      await localStore(db).read((query) =>
        searchQuestions(query, "nextTick", "microtasks", "node"),
      )
    ).length > 0,
  );
  assert.equal(
    (
      await localStore(db).read((query) =>
        searchQuestions(query, "nextTick", "microtasks", "react"),
      )
    ).length,
    0,
  );
  await assert.doesNotReject(() =>
    localStore(db).read((query) => searchQuestions(query, '" OR * - : ( )')),
  );
  const added = (await execute(
    {
      action: "question",
      category_id: "node",
      question: "How do you profile a unique zebraconcept workload?",
      answer:
        "Investigate the workload with measurements and reproducible traces.",
      tradeoffs: "",
      failure_modes: "",
      tags: ["profile"],
    },
    localStore(db),
  )) as { id: string };
  assert.equal(
    (
      await localStore(db).read((query) =>
        searchQuestions(query, "zebraconcept"),
      )
    )[0].id,
    added.id,
  );
  db.close();
});
test("reviews preserve explanations, reject stale edits, and are retry-idempotent", async () => {
  const db = createStudyFixture(new Database(":memory:"));
  const now = new Date(Date.now() + 1000);
  const card = (await getSnapshot(localStore(db), now)).cards[0];
  const op = {
    action: "review",
    id: card.card_id,
    version: card.version,
    request_id: randomUUID(),
    rating: "good",
    explanation: "My explanation, with an example and trade-off.",
  };
  await execute(op, localStore(db), now);
  await execute(op, localStore(db), now);
  const row = db
    .prepare("SELECT * FROM flashcards WHERE id=?")
    .get(card.card_id) as { repetitions: number };
  assert.equal(row.repetitions, 1);
  assert.equal(
    (db.prepare("SELECT count(*) AS n FROM reviews").get() as { n: number }).n,
    1,
  );
  await assert.rejects(
    () => execute({ ...op, request_id: randomUUID() }, localStore(db), now),
    /another tab/,
  );
  await assert.rejects(
    () =>
      execute(
        { ...op, id: "missing", request_id: randomUUID() },
        localStore(db),
        now,
      ),
    /not found/,
  );
  const topic = (await getSnapshot(localStore(db))).topics[0];
  const edit = {
    action: "topic",
    id: topic.id,
    version: 0,
    completed: true,
    priority: 1,
    notes: "My actual notes",
    due_at: null,
  };
  await execute(edit, localStore(db));
  await assert.rejects(() => execute(edit, localStore(db)), /another tab/);
  assert.equal(
    (await getSnapshot(localStore(db))).topics.find((t) => t.id === topic.id)
      ?.notes,
    "My actual notes",
  );
  db.close();
});
test("timed mocks interleave categories, resume, lock late responses, and queue weak concepts", async () => {
  const db = createStudyFixture(new Database(":memory:"));
  const now = new Date(Date.now() + 1000);
  const { id } = (await execute(
    { action: "mock-start", count: 8, minutes: 5 },
    localStore(db),
    now,
  )) as { id: string };
  let mock = (await getSnapshot(localStore(db))).mocks[0];
  assert.equal(mock.id, id);
  assert.equal(new Set(mock.items.map((q) => q.question_id)).size, 8);
  assert.deepEqual(
    mock.items.map((i) => i.category_id),
    [
      "react",
      "node",
      "aws",
      "leadership",
      "react",
      "node",
      "aws",
      "leadership",
    ],
  );
  assert.ok(mock.items.every((i) => !("answer" in i)));
  const items = mock.items.map((i, n) => ({
    question_id: i.question_id,
    response: "Saved response " + n,
    self_score: n === 0 ? 1 : 4,
  }));
  await execute(
    { action: "mock-save", id, version: 0, submit: false, items },
    localStore(db),
    now,
  );
  assert.equal(
    (await getSnapshot(localStore(db))).mocks[0].items[0].response,
    "Saved response 0",
  );
  await assert.rejects(
    execute({ action: "mock-save", id, version: 0, submit: false, items }, localStore(db), now),
    /changed on another device/,
  );
  const late = new Date(now.getTime() + 6 * 60000);
  const lateSave = (await execute(
    {
      action: "mock-save",
      id,
      version: 1,
      submit: true,
      items: items.map((i) => ({ ...i, response: "Late replacement", self_score: 5 })),
    },
    localStore(db),
    late,
  )) as MockSaveResult;
  assert.equal(lateSave.expired, true);
  assert.equal(lateSave.submitted, false);
  assert.deepEqual(lateSave.items, items);
  assert.equal((await getSnapshot(localStore(db))).mocks[0].submitted_at, null);
  const submission = (await execute(
    { action: "mock-save", id, version: lateSave.version, submit: true, items },
    localStore(db),
    late,
  )) as MockSaveResult;
  assert.equal(submission.submitted, true);
  mock = (await getSnapshot(localStore(db))).mocks[0];
  assert.equal(mock.score, 73);
  assert.equal(mock.items[0].response, "Saved response 0");
  assert.ok(mock.items[0].answer);
  const qid = mock.items[0].question_id;
  const snap = await getSnapshot(localStore(db), late);
  assert.equal(snap.questions.find((q) => q.id === qid)?.revision_priority, 1);
  assert.ok(
    snap.cards.find((c) => c.id === qid)!.next_review_at <= late.toISOString(),
  );
  assert.ok(snap.weakTags.length > 0);
  const journalCount = snap.activity.length;
  await execute(
    { action: "mock-save", id, version: 2, submit: true, items },
    localStore(db),
    late,
  );
  assert.equal(
    (await getSnapshot(localStore(db))).activity.length,
    journalCount,
  );
  await assert.rejects(
    execute(
      {
        action: "mock-save",
        id,
        version: lateSave.version,
        submit: true,
        items: items.map((item) => ({ ...item, response: "Other device draft" })),
      },
      localStore(db),
      late,
    ),
    /already been submitted/,
  );
  db.close();
});
test("invalid mock submissions roll back all partial saves; empty responses score zero", async () => {
  const db = createStudyFixture(new Database(":memory:"));
  const { id } = (await execute(
    { action: "mock-start", count: 4, minutes: 10 },
    localStore(db),
  )) as { id: string };
  const mock = (await getSnapshot(localStore(db))).mocks[0];
  const first = mock.items[0].question_id;
  await assert.rejects(
    () =>
      execute(
        {
          action: "mock-save",
          id,
          version: 0,
          submit: true,
          items: [
            { question_id: first, response: "Some response", self_score: null },
          ],
        },
        localStore(db),
      ),
    /Self-score/,
  );
  assert.equal(
    (await getSnapshot(localStore(db))).mocks[0].items[0].response,
    "",
  );
  await execute(
    {
      action: "mock-save",
      id,
      version: 0,
      submit: true,
      items: [{ question_id: first, response: "", self_score: 5 }],
    },
    localStore(db),
  );
  assert.equal((await getSnapshot(localStore(db))).mocks[0].score, 0);
  db.close();
});
test("legacy imports preserve every raw value and are repeatable without replacing existing records", async () => {
  const db = createStudyFixture(new Database(":memory:"));
  const before = await getSnapshot(localStore(db));
  const payload = {
    architect_documents: JSON.stringify([
      {
        id: "doc-1",
        name: "Personal document",
        content: "My original content",
      },
    ]),
    whiteboardTabs: [{ id: "tab-1", shapes: [{ x: 1, y: 2 }] }],
    "guide-ratings-react-frontend": { a: 5 },
    unknownHistory: { attempts: [1, 2, 3] },
  };
  await execute(
    { action: "import", source: "old-backup.json", payload },
    localStore(db),
  );
  await execute(
    { action: "import", source: "old-backup.json", payload },
    localStore(db),
  );
  const after = await getSnapshot(localStore(db));
  assert.equal(after.imports.length, 2);
  assert.equal(after.legacy.records, before.legacy.records + 4);
  assert.ok(after.materials.some((m) => m.content === "My original content"));
  assert.ok(
    before.materials.every((m) =>
      after.materials.some((a) => a.id === m.id && a.content === m.content),
    ),
  );
  const raw = db
    .prepare(
      "SELECT payload FROM legacy_records WHERE record_key='unknownHistory'",
    )
    .get() as { payload: string };
  assert.deepEqual(JSON.parse(raw.payload), payload.unknownHistory);
  db.close();
});
test("previously imported assessment ratings feed the current assessment and AI roadmap", async () => {
  const db = createStudyFixture(new Database(":memory:"));
  try {
    const store = localStore(db);
    const guide = (await getSnapshot(store)).materials.find((item) => item.kind === "guide")!;
    const skill = JSON.parse(guide.content).skills[0];
    const ratings = [{ skillName: skill.name, rating: 3 }, { skillName: "Unknown", rating: 5 }];
    for (const value of [ratings, JSON.stringify(ratings)]) {
      await execute({ action: "import", source: "old app", payload: { assessmentResults: value } }, store);
      assert.deepEqual((await getSnapshot(store, new Date(), true, "assessment")).assessmentRatings, {
        [skill.id]: 3,
      });
    }
    assert.deepEqual(await assessmentForAI(store), [
      { skill: skill.name, category: guide.category_id, rating: 3 },
    ]);
    await execute({ action: "tool-state", key: "assessment", version: -1, content: "{}" }, store);
    assert.deepEqual((await getSnapshot(store, new Date(), true, "assessment")).assessmentRatings, {});
    assert.deepEqual(await assessmentForAI(store), []);
  } finally {
    db.close();
  }
});

test("partial preference saves preserve Slack changes made by another device", async () => {
  const db = createStudyFixture(new Database(":memory:"));
  try {
    const store = localStore(db);
    const initial = (await getSnapshot(store)).settings;
    await Promise.all([
      execute({ action: "settings", settings: { slack_enabled: true } }, store),
      execute({ action: "settings", settings: { daily_minutes: 45 } }, store),
    ]);
    assert.deepEqual((await getSnapshot(store)).settings, {
      ...initial,
      slack_enabled: true,
      daily_minutes: 45,
    });
  } finally {
    db.close();
  }
});

test("full snapshots restore schedules, mock drafts, note versions and history atomically", async () => {
  const db = createStudyFixture(new Database(":memory:"));
  const now = new Date(Date.now() + 1000);
  const card = (await getSnapshot(localStore(db))).cards[0];
  await execute(
    {
      action: "review",
      id: card.card_id,
      version: 0,
      request_id: randomUUID(),
      rating: "easy",
      explanation: "A preserved explanation",
    },
    localStore(db),
    now,
  );
  const note = (await execute(
    {
      action: "material",
      title: "My design",
      category_id: "react",
      content: "Version one",
      kind: "note",
    },
    localStore(db),
  )) as { id: string };
  await execute(
    {
      action: "material",
      id: note.id,
      version: 0,
      title: "My design",
      category_id: "react",
      content: "Version two",
      kind: "note",
    },
    localStore(db),
  );
  await execute(
    { action: "mock-start", count: 4, minutes: 10 },
    localStore(db),
  );
  const snapshot = await exportData(localStore(db));
  const copy = createStudyFixture(new Database(":memory:"));
  await restoreData(snapshot, localStore(copy));
  assert.equal(
    (await getSnapshot(localStore(copy))).cards.find(
      (c) => c.card_id === card.card_id,
    )?.repetitions,
    1,
  );
  assert.equal((await getSnapshot(localStore(copy))).mocks.length, 1);
  assert.equal(
    (await getSnapshot(localStore(copy))).materials.find(
      (m) => m.id === note.id,
    )?.content,
    "Version two",
  );
  assert.equal(
    (
      copy
        .prepare("SELECT content FROM material_versions WHERE material_id=?")
        .get(note.id) as { content: string }
    ).content,
    "Version one",
  );
  const broken = structuredClone(snapshot);
  (broken.tables.topics as Record<string, unknown>[])[0].category_id =
    "missing";
  await assert.rejects(() => restoreData(broken, localStore(copy)));
  assert.equal(
    (await getSnapshot(localStore(copy))).materials.find(
      (m) => m.id === note.id,
    )?.content,
    "Version two",
  );
  assert.deepEqual(copy.pragma("foreign_key_check"), []);
  copy.close();
  db.close();
});
test("progress persists after reopening SQLite, and the daily plan respects its budget", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "arch90-test-"));
  try {
    const file = path.join(dir, "prep.sqlite");
    let db = createStudyFixture(new Database(file));
    const topic = (await getSnapshot(localStore(db))).topics[0];
    await execute(
      {
        action: "topic",
        id: topic.id,
        version: 0,
        completed: true,
        priority: 2,
        notes: "Persist me",
        due_at: null,
      },
      localStore(db),
    );
    db.close();
    db = initialize(new Database(file));
    const snap = await getSnapshot(localStore(db));
    assert.equal(snap.topics.find((t) => t.id === topic.id)?.completed, 1);
    assert.ok(
      snap.plan.reduce((sum, p) => sum + p.minutes, 0) <=
        snap.settings.daily_minutes,
    );
    assert.deepEqual(db.pragma("integrity_check"), [{ integrity_check: "ok" }]);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test("notification checks do not send outside the configured hour or with disabled channels", async () => {
  const db = createStudyFixture(new Database(":memory:"));
  await execute(
    {
      action: "settings",
      settings: {
        daily_minutes: 30,
        timezone: "Asia/Kolkata",
        reminder_hour: 9,
        desktop_enabled: false,
        slack_enabled: false,
      },
    },
    localStore(db),
  );
  assert.deepEqual(
    await notify(false, db, new Date("2026-12-02T00:00:00Z")),
    [],
  );
  assert.deepEqual(await notify(true, db), []);
  assert.equal(
    (
      db.prepare("SELECT count(*) AS n FROM notifications").get() as {
        n: number;
      }
    ).n,
    0,
  );
  db.close();
});

test("curriculum updates preserve study history and refresh search and chapter navigation", async () => {
  const { updateCurriculum } = await import("@/features/content-import/update-curriculum");
  const db = createStudyFixture(new Database(":memory:"));
  try {
    const store = localStore(db);
    const before = await getSnapshot(store);
    const guide = before.materials.find((material) => material.kind === "guide")!;
    const prompt = before.questions.find((question) => !question.answer)!;
    const existingCard = before.cards.find((card) => card.id === "scenario-1")!;
    await execute({
      action: "mock-start", count: 4, minutes: 5,
    }, store);
    const originalMock = (await getSnapshot(store)).mocks[0];
    const file = {
      questions: [
        { id: prompt.id, answer: "A searchable rendezvous example explains the trade-off." },
        { id: existingCard.id, tags: ["updated-content"] },
      ],
      guides: [{ id: guide.id, title: "1. Revised study chapter" }],
    };
    assert.deepEqual(await updateCurriculum(store, file), {
      changedQuestions: 2, newFlashcards: 1, changedGuides: 1,
    });
    assert.deepEqual(await updateCurriculum(store, file), {
      changedQuestions: 0, newFlashcards: 0, changedGuides: 0,
    });
    const after = await getSnapshot(store);
    assert.deepEqual(after.mocks[0], originalMock);
    assert.equal(after.cards.find((card) => card.id === existingCard.id)?.next_review_at, existingCard.next_review_at);
    assert.ok(after.cards.some((card) => card.id === prompt.id));
    assert.equal(after.guideChapters.find((chapter) => "guide-" + chapter.slug === guide.id)?.title, file.guides[0].title);
    assert.equal((await store.read((query) => searchQuestions(query, "rendezvous")))[0]?.id, prompt.id);
    await assert.rejects(updateCurriculum(store, {
      questions: [{ id: prompt.id, answer: "This change must roll back as one transaction." }],
      guides: [{ id: "unknown-guide", title: "Missing chapter" }],
    }), /Unknown IDs/);
    assert.deepEqual((await getSnapshot(store)).questions, after.questions);
  } finally {
    db.close();
  }
});
