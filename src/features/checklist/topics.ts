import { z } from "zod";
import { recordId } from "@/lib/http/validation";
import type { Query } from "@/lib/db/store";
import { activity } from "@/features/activity-history/record";
import { timestamp } from "@/lib/db/sqlite";
import { InputError } from "@/lib/http/input-error";

export const topicUpdateSchema = z.object({
  action: z.literal("topic"),
  id: recordId,
  version: z.number().int().nonnegative(),
  completed: z.boolean(),
  priority: z.number().int().min(1).max(3),
  notes: z.string().max(30000),
  due_at: z.string().datetime().nullable(),
});

export async function updateTopic(db: Query, op: z.infer<typeof topicUpdateSchema>) {
  const previous = await db.get("SELECT * FROM topics WHERE id=?", op.id);
  if (!previous) throw new InputError("Topic not found", 404);
  const result = await db.run(
    "UPDATE topics SET completed=?,priority=?,notes=?,due_at=?,version=version+1,updated_at=? WHERE id=? AND version=?",
    Number(op.completed),
    op.priority,
    op.notes,
    op.due_at,
    timestamp(),
    op.id,
    op.version,
  );
  if (!result.changes)
    throw new InputError(
      "This topic changed in another tab. Refresh before saving.",
      409,
    );
  await activity(db, "topic", op.id, { previous, changes: op });
  return { ok: true };
}
