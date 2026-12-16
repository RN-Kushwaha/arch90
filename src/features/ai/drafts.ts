import { z } from "zod";
import { categorySchema } from "@/lib/http/validation";
import type { Query, Store } from "@/lib/db/store";
import { activity } from "@/features/activity-history/record";
import { hash } from "@/lib/ids";
import { timestamp } from "@/lib/db/sqlite";
import { insertQuestion } from "@/features/knowledge-bank/questions";

export const aiDraftSchema = z.object({
  action: z.literal("ai-save"),
  request_id: z.string().uuid(),
  draft_key: z.string().min(1).max(250).optional(),
  kind: z.enum(["flashcard", "checklist"]),
  category_id: categorySchema,
  title: z.string().trim().min(10).max(180),
  content: z.string().trim().min(10).max(1800),
});

function aiDraftItemId(key: string) {
  return "ai:draft:" + hash(key);
}

async function savedAiDraft(db: Query, id: string) {
  if (await db.get("SELECT id FROM questions WHERE id=?", id))
    return { id, kind: "flashcard" as const };
  if (await db.get("SELECT id FROM topics WHERE id=?", id))
    return { id, kind: "checklist" as const };
  return null;
}

export function getSavedAiDraft(store: Store, key: string) {
  return store.read((db) => savedAiDraft(db, aiDraftItemId(key)));
}

export async function saveAiDraft(db: Query, op: z.infer<typeof aiDraftSchema>) {
  const id = op.draft_key ? aiDraftItemId(op.draft_key) : "ai:" + op.request_id;
  const saved = await savedAiDraft(db, id);
  if (saved) return { ...saved, duplicate: true };
  if (op.kind === "flashcard") {
    await insertQuestion(db, {
      id, category_id: op.category_id, question: op.title, answer: op.content,
      tags: ["ai-assisted"], source: "ai-reviewed",
    });
  } else {
    await db.run(
      "INSERT INTO topics (id,category_id,title,notes,priority,source,tags,updated_at) VALUES (?,?,?,?,?,?,?,?)",
      id, op.category_id, op.title, op.content, 2, "ai-reviewed", '["ai-assisted"]', timestamp(),
    );
  }
  await activity(db, "ai-save", id, op.kind);
  return { id, kind: op.kind, duplicate: false };
}
