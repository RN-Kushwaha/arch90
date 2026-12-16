import { activeSource } from "@/features/subjects/study-visibility";
import { z } from "zod";
import { categorySchema } from "@/lib/http/validation";
import type { Query } from "@/lib/db/store";
import { activity } from "@/features/activity-history/record";
import { randomUUID } from "node:crypto";
import { timestamp } from "@/lib/db/sqlite";
import { decodeTags } from "@/lib/db/decode-tags";
import { defaultRubric } from "./rubric";
import type { Question } from "./types";

export const tagsSchema = z.array(z.string().trim().min(1).max(60)).max(15);

export const questionCreateSchema = z.object({
  action: z.literal("question"),
  category_id: categorySchema,
  question: z.string().trim().min(10).max(3000),
  answer: z.string().trim().min(10).max(30000),
  tradeoffs: z.string().max(10000),
  failure_modes: z.string().max(10000),
  tags: tagsSchema,
});

export async function insertQuestion(
  db: Query,
  q: {
    id: string;
    category_id: Question["category_id"];
    question: string;
    answer?: string;
    tradeoffs?: string;
    failure_modes?: string;
    rubric?: string;
    tags: string[];
    source: string;
  },
) {
  const now = timestamp();
  const result = await db.run(
    "INSERT OR IGNORE INTO questions (id,category_id,question,answer,tradeoffs,failure_modes,rubric,tags,source,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
    q.id,
    q.category_id,
    q.question,
    q.answer || "",
    q.tradeoffs || "",
    q.failure_modes || "",
    q.rubric || defaultRubric,
    JSON.stringify(q.tags),
    q.source,
    now,
    now,
  );
  if (q.answer)
    await db.run(
      "INSERT OR IGNORE INTO flashcards (id,question_id,next_review_at) VALUES (?,?,?)",
      "card-" + q.id,
      q.id,
      now,
    );
  return result.changes;
}

export async function searchQuestions(
  db: Query,
  query = "",
  tag = "",
  category = "",
  limit?: number,
): Promise<Question[]> {
  const terms =
    query
      .normalize("NFKC")
      .match(/[\p{L}\p{N}_]+/gu)
      ?.slice(0, 15) || [];
  const match = terms.map((t) => '"' + t + '"*').join(" AND ");
  let sql = "SELECT q.* FROM questions q";
  const params: (string | number)[] = [];
  if (match) {
    sql += " JOIN questions_fts ON questions_fts.rowid=q.rowid";
  }
  sql += ` WHERE q.${activeSource}`;
  if (match) {
    sql += " AND questions_fts MATCH ?";
    params.push(match);
  }
  if (tag) {
    sql += " AND EXISTS(SELECT 1 FROM json_each(q.tags) WHERE value=?)";
    params.push(tag);
  }
  if (category) {
    sql += " AND q.category_id=?";
    params.push(category);
  }
  sql += " ORDER BY q.revision_priority DESC, q.created_at DESC, q.id";
  if (limit !== undefined) {
    sql += " LIMIT ?";
    params.push(limit);
  }
  return decodeTags<Question>(await db.all(sql, ...params));
}

export async function addQuestion(db: Query, op: z.infer<typeof questionCreateSchema>) {
  const qid = randomUUID();
  await insertQuestion(db, {
    ...op,
    id: qid,
    tags: [...new Set(op.tags)],
    source: "personal",
  });
  await activity(db, "question", qid, "Added a personal scenario");
  return { id: qid };
}
