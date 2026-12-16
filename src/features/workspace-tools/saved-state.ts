import { z } from "zod";
import type { Query } from "@/lib/db/store";
import { activity } from "@/features/activity-history/record";
import { timestamp } from "@/lib/db/sqlite";
import { InputError } from "@/lib/http/input-error";
import type { Material } from "@/features/library/types";

export const toolStateSchema = z.object({
  action: z.literal("tool-state"),
  key: z.enum(["whiteboard", "diagrams", "ai-chat", "assessment", "bookshelf"]),
  version: z.number().int().min(-1),
  content: z.string().max(5000000),
});

export async function saveToolState(db: Query, op: z.infer<typeof toolStateSchema>) {
  const mid = "tool-state-" + op.key;
  const previous = (await db.get(
    "SELECT * FROM materials WHERE id=?",
    mid,
  )) as Material | undefined;
  if ((previous?.version ?? -1) !== op.version)
    throw new InputError(
      "This tool changed in another tab. Reload before saving.",
      409,
    );
  const content = JSON.parse(op.content);
  if (op.key === "bookshelf") z.array(z.string().min(1).max(200)).max(10000).parse(content);
  if (previous) {
    await db.run(
      "INSERT INTO material_versions (material_id,content,title,created_at) VALUES (?,?,?,?)",
      mid,
      previous.content,
      previous.title,
      timestamp(),
    );
    await db.run(
      "UPDATE materials SET content=?,version=version+1,updated_at=? WHERE id=?",
      op.content,
      timestamp(),
      mid,
    );
  } else
    await db.run(
      "INSERT INTO materials (id,kind,title,category_id,content,source,updated_at) VALUES (?,?,?,?,?,?,?)",
      mid,
      "tool-state",
      op.key,
      "aws",
      op.content,
      "personal",
      timestamp(),
    );
  await activity(db, "tool-state", mid, "Saved " + op.key);
  return { version: op.version + 1 };
}
