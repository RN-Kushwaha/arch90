import { activeSource } from "@/features/subjects/study-visibility";
import { z } from "zod";
import { recordId } from "@/lib/http/validation";
import type { Query, Store } from "@/lib/db/store";
import { activity } from "@/features/activity-history/record";
import { randomUUID } from "node:crypto";
import { categories } from "@/features/study-workspace/categories";
import { decodeTags } from "@/lib/db/decode-tags";
import { InputError } from "@/lib/http/input-error";
import type { Mock, MockItem, MockDraft, MockSaveResult } from "./types";

const score = z.number().int().min(0).max(5).nullable();

export const mockStartSchema = z.object({
  action: z.literal("mock-start"),
  count: z.number().int().min(4).max(32),
  minutes: z.number().int().min(5).max(120),
});

export const mockSaveSchema = z.object({
  action: z.literal("mock-save"),
  id: recordId,
  version: z.number().int().nonnegative(),
  submit: z.boolean(),
  items: z
    .array(
      z.object({
        question_id: recordId,
        response: z.string().max(15000),
        self_score: score,
      }),
    )
    .max(32),
});

type MockHeader = Omit<Mock, "items">;
async function mockItems(db: Query, mock: MockHeader) {
  const fields = mock.submitted_at
    ? ",answer,rubric,tradeoffs,failure_modes"
    : "";
  return decodeTags<MockItem>(
    await db.all(
      `SELECT question_id,category_id,prompt,tags,response,self_score${fields} FROM mock_items WHERE mock_id=? ORDER BY position`,
      mock.id,
    ),
  );
}

export async function mockDetail(store: Store, id: string): Promise<Mock> {
  return store.read(async (db) => {
    const mock = (await db.get("SELECT * FROM mocks WHERE id=?", id)) as
      MockHeader | undefined;
    if (!mock) throw new InputError("Mock not found.", 404);
    return { ...mock, items: await mockItems(db, mock) };
  });
}

export async function mockHistory(store: Store, offset: number) {
  return store.read(async (db) => {
    const rows = await db.all(
      `SELECT m.*, (SELECT count(*) FROM mock_items WHERE mock_id=m.id) AS item_count
       FROM mocks m WHERE submitted_at IS NOT NULL
       ORDER BY started_at DESC, id DESC LIMIT 21 OFFSET ?`,
      offset,
    );
    return {
      entries: rows.slice(0, 20) as unknown as (MockHeader & {
        item_count: number;
      })[],
      next: rows.length > 20 ? offset + 20 : null,
    };
  });
}

export async function getMocks(db: Query, compact: boolean): Promise<Mock[]> {
  const mocks = (await db.all(
    compact
      ? `SELECT * FROM (SELECT * FROM mocks WHERE submitted_at IS NOT NULL ORDER BY started_at DESC LIMIT 12)
       UNION ALL SELECT * FROM mocks WHERE submitted_at IS NULL ORDER BY started_at DESC`
      : "SELECT * FROM mocks ORDER BY started_at DESC",
  )) as MockHeader[];
  const result: Mock[] = [];
  for (const mock of mocks)
    result.push({
      ...mock,
      items: compact && mock.submitted_at ? [] : await mockItems(db, mock),
    });
  return result;
}

export async function startMock(db: Query, op: z.infer<typeof mockStartSchema>, now: Date) {
  const existing = (await db.get(
    "SELECT id FROM mocks WHERE submitted_at IS NULL",
  )) as { id: string } | undefined;
  if (existing)
    throw new InputError(
      "Resume or submit the existing mock before starting another.",
      409,
    );
  const selected = await db.all(
    `SELECT ranked.* FROM (
      SELECT questions.*, row_number() OVER (
        PARTITION BY category_id ORDER BY revision_priority DESC, random()
      ) AS category_position FROM questions WHERE ${activeSource} AND answer<>''
    ) AS ranked JOIN json_each(?) AS sequence ON sequence.value=ranked.category_id
    ORDER BY category_position, sequence.key LIMIT ?`, JSON.stringify(categories.map(category => category.id)), op.count,
  );
  if (selected.length < op.count)
    throw new InputError("Not enough answered scenarios for this paper.");
  const mid = randomUUID();
  await db.run(
    "INSERT INTO mocks (id,started_at,expires_at) VALUES (?,?,?)",
    mid,
    now.toISOString(),
    new Date(now.getTime() + op.minutes * 60000).toISOString(),
  );
  await db.run(
    `INSERT INTO mock_items (mock_id,position,question_id,category_id,prompt,answer,tradeoffs,failure_modes,rubric,tags)
    SELECT ?,key,value->>'id',value->>'category_id',value->>'question',value->>'answer',
      value->>'tradeoffs',value->>'failure_modes',value->>'rubric',value->>'tags'
    FROM json_each(?)`,
    mid,
    JSON.stringify(selected),
  );
  await activity(db, "mock-start", mid, {
    count: op.count,
    minutes: op.minutes,
  });
  return { id: mid };
}

export async function saveMock(
  db: Query,
  op: { id: string; version: number; submit: boolean; items: MockDraft[] },
  now: Date,
): Promise<MockSaveResult> {
  const mock = (await db.get("SELECT * FROM mocks WHERE id=?", op.id)) as
    MockHeader | undefined;
  if (!mock) throw new InputError("Mock not found", 404);
  const at = now.toISOString();
  const expired = mock.expires_at <= at;
  if (!mock.submitted_at && mock.version !== op.version) {
    throw new InputError("This mock changed on another device or tab.", 409);
  }
  const drafts = new Map(op.items.map((item) => [item.question_id, item]));
  if (drafts.size !== op.items.length)
    throw new InputError("Duplicate answers in submission.");

  const stored = (await db.all(
    "SELECT question_id,response,self_score FROM mock_items WHERE mock_id=? ORDER BY position",
    op.id,
  )) as MockDraft[];
  if (op.items.some((item) => !stored.some((previous) => previous.question_id === item.question_id)))
    throw new InputError("Answer does not belong to this mock.");

  if (mock.submitted_at) {
    const matches = op.items.every((item) => stored.some((previous) =>
      previous.question_id === item.question_id &&
      previous.response === item.response &&
      previous.self_score === (item.response.trim() ? item.self_score : 0),
    ));
    if (!op.submit || !matches)
      throw new InputError("This mock has already been submitted.", 409);
    return { id: op.id, version: mock.version, expired, submitted: true, items: [] };
  }

  let discarded = false;
  const items = stored.map((previous) => {
    const draft = drafts.get(previous.question_id) ?? previous;
    const response = expired ? previous.response : draft.response;
    const rejected = response !== draft.response;
    discarded ||= rejected;
    return {
      question_id: previous.question_id,
      response,
      self_score: response.trim()
        ? (rejected ? previous.self_score : draft.self_score)
        : 0,
    };
  });
  // Let the user review the persisted answers before scoring text that missed the deadline.
  const submitted = op.submit && !discarded;
  if (submitted && items.some((item) => item.self_score === null))
    throw new InputError("Self-score every answered question before submitting.");

  const changed = items.filter((item, index) =>
    item.response !== stored[index].response || item.self_score !== stored[index].self_score,
  );
  if (changed.length) {
    await db.run(
      `WITH drafts AS (
        SELECT value->>'question_id' AS question_id, value->>'response' AS response,
          value->>'self_score' AS self_score FROM json_each(?)
      )
      UPDATE mock_items SET response=drafts.response,self_score=drafts.self_score
      FROM drafts WHERE mock_id=? AND mock_items.question_id=drafts.question_id`,
      JSON.stringify(changed),
      op.id,
    );
  }
  if (submitted) {
    const missed = JSON.stringify(items
      .filter((item) => (item.self_score ?? 0) <= 2)
      .map((item) => item.question_id));
    await db.run(
      "UPDATE questions SET revision_priority=1 WHERE id IN (SELECT value FROM json_each(?))",
      missed,
    );
    await db.run(
      "UPDATE flashcards SET next_review_at=?,version=version+1 WHERE question_id IN (SELECT value FROM json_each(?))",
      at,
      missed,
    );
    const total = items.reduce((sum, item) => sum + (item.self_score ?? 0), 0);
    const percent = Math.round((total / (items.length * 5)) * 100);
    await db.run(
      "UPDATE mocks SET submitted_at=?,score=?,version=version+1 WHERE id=?",
      at,
      percent,
      op.id,
    );
    await activity(db, "mock-submit", op.id, { score: percent, expired });
  } else if (changed.length) {
    await db.run("UPDATE mocks SET version=version+1 WHERE id=?", op.id);
    await activity(db, "mock-draft", op.id, { answered: items.filter(item => item.response.trim()).length, total: items.length });
  }
  return {
    id: op.id,
    version: mock.version + Number(submitted || changed.length > 0),
    expired,
    submitted,
    items,
  };
}
