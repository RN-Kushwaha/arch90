import { z } from "zod";
import { questionCreateSchema } from "@/features/knowledge-bank/questions";
import { timestamp } from "@/lib/db/sqlite";
import type { Query, Store } from "@/lib/db/store";
import { InputError } from "@/lib/http/input-error";
import { recordId } from "@/lib/http/validation";

const questionUpdateSchema = questionCreateSchema
  .omit({ action: true, category_id: true })
  .partial()
  .extend({ id: recordId })
  .strict();

const guideUpdateSchema = z.strictObject({
  id: recordId,
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().min(1).max(10000).optional(),
  whatToLearn: z.array(z.string()).optional(),
  poc: z.string().max(10000).optional(),
  interviewQuestions: z.array(z.string()).optional(),
  additionalTopics: z.array(z.string()).optional(),
  proTip: z.string().max(10000).optional(),
  resources: z.array(z.object({ name: z.string(), url: z.httpUrl() })).optional(),
});
const curriculumUpdateSchema = z.strictObject({
  questions: z.array(questionUpdateSchema).default([]),
  guides: z.array(guideUpdateSchema).default([]),
});

async function checkIds(
  db: Query,
  updates: { id: string }[],
  table: "questions" | "materials",
) {
  const ids = updates.map(({ id }) => id);
  if (new Set(ids).size !== ids.length) throw new InputError(`Duplicate IDs for ${table}.`);
  const missing = await db.all(
    `SELECT value AS id FROM json_each(?)
    WHERE value NOT IN (SELECT id FROM ${table}${table === "materials" ? " WHERE kind='guide'" : ""})`,
    JSON.stringify(ids),
  );
  if (missing.length) throw new InputError(`Unknown IDs in ${table}: ${missing.map((row) => row.id).join(", ")}`);
}

export function updateCurriculum(store: Store, input: unknown) {
  const { questions, guides } = curriculumUpdateSchema.parse(input);
  const now = timestamp();
  return store.write(async (db) => {
    let changedQuestions = 0;
    let newFlashcards = 0;
    let changedGuides = 0;
    if (questions.length) {
      await checkIds(db, questions, "questions");
      const payload = JSON.stringify(questions);
      ({ changes: changedQuestions } = await db.run(
        `WITH updated AS (
          SELECT q.id, COALESCE(e.value->>'question',q.question) AS question,
            COALESCE(e.value->>'answer',q.answer) AS answer,
            COALESCE(e.value->>'tradeoffs',q.tradeoffs) AS tradeoffs,
            COALESCE(e.value->>'failure_modes',q.failure_modes) AS failure_modes,
            COALESCE(e.value->'tags',q.tags) AS tags
          FROM questions q JOIN json_each(?) e ON q.id=e.value->>'id'
        )
        UPDATE questions AS q SET question=u.question,answer=u.answer,tradeoffs=u.tradeoffs,
          failure_modes=u.failure_modes,tags=u.tags,updated_at=?
        FROM updated u WHERE q.id=u.id AND
          (q.question,q.answer,q.tradeoffs,q.failure_modes,json(q.tags)) IS NOT
          (u.question,u.answer,u.tradeoffs,u.failure_modes,json(u.tags))`,
        payload,
        now,
      ));
      ({ changes: newFlashcards } = await db.run(
        `INSERT OR IGNORE INTO flashcards (id,question_id,next_review_at)
          SELECT 'card-' || q.id,q.id,? FROM questions q JOIN json_each(?) e
          ON q.id=e.value->>'id' WHERE q.answer<>''`,
        now,
        payload,
      ));
    }
    if (guides.length) {
      await checkIds(db, guides, "materials");
      const payload = JSON.stringify(guides);
      // Retain the previous guide text in the same transaction as the update.
      const edits = `SELECT materials.id,title,content,
        json_patch(content,json_remove(e.value,'$.id')) AS revised,
        COALESCE(e.value->>'title', title) AS new_title
        FROM materials JOIN json_each(?) e ON materials.id=e.value->>'id'
        WHERE kind='guide'`;
      await db.run(
        `WITH edits AS (${edits})
        INSERT INTO material_versions (material_id,content,title,created_at)
        SELECT id,content,title,? FROM edits
        WHERE json(content) IS NOT revised OR title IS NOT new_title`,
        payload,
        now,
      );
      ({ changes: changedGuides } = await db.run(
        `WITH edits AS (${edits})
        UPDATE materials AS m SET content=e.revised,title=e.new_title,
          version=m.version+1,updated_at=?
        FROM edits e WHERE m.id=e.id AND (json(m.content) IS NOT e.revised OR m.title IS NOT e.new_title)`,
        payload,
        now,
      ));
    }
    return { changedQuestions, newFlashcards, changedGuides };
  });
}
