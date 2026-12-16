import { z } from "zod";

import type { Query } from "@/lib/db/store";
import { timestamp } from "@/lib/db/sqlite";
import { hash } from "@/lib/ids";
import { categoryFor } from "@/features/study-workspace/categories";
import { insertQuestion } from "@/features/knowledge-bank/questions";
import { activity } from "@/features/activity-history/record";

export const contentImportSchema = z.object({
  action: z.literal("import"),
  source: z.string().min(1).max(200),
  payload: z.record(z.string(), z.unknown()),
});

function unpack(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}
export async function importBrowserData(
  db: Query,
  source: string,
  payload: Record<string, unknown>,
) {
  const iid = hash(JSON.stringify(payload));
  if (await db.get("SELECT id FROM imports WHERE id=?", iid))
    return { duplicate: true, count: 0 };
  const now = timestamp();
  let count = 0;
  await db.run("INSERT INTO imports VALUES (?,?,?,?)", iid, source, 0, now);
  for (const [key, original] of Object.entries(payload)) {
    const value = unpack(original);
    const rid = hash(iid + key);
    await db.run(
      "INSERT INTO legacy_records VALUES (?,?,?,?,?)",
      rid,
      iid,
      key,
      JSON.stringify(original),
      now,
    );
    count++;
    const values = Array.isArray(value) ? value : [value];
    for (const [index, item] of values.entries()) {
      const obj = (
        item && typeof item === "object" ? item : { content: item }
      ) as Record<string, unknown>;
      const sid = rid + "-" + index;
      const category = categoryFor(
        String(obj.category || obj.category_id || key),
      );
      if (typeof obj.question === "string" && typeof obj.answer === "string") {
        await insertQuestion(db, {
          id: sid,
          category_id: category,
          question: obj.question,
          answer: obj.answer,
          tags: ["imported"],
          source,
        });
      } else {
        const title = String(
          obj.title || obj.name || obj.skillName || `${key} ${index + 1}`,
        ).slice(0, 200);
        const content =
          typeof obj.content === "string"
            ? obj.content
            : (JSON.stringify(item, null, 2) ?? "");
        const kind = /note/i.test(key)
          ? "note"
          : /document/i.test(key)
            ? "document"
            : "legacy";
        await db.run(
          "INSERT INTO materials (id,kind,title,category_id,content,source,updated_at) VALUES (?,?,?,?,?,?,?)",
          sid,
          kind,
          title,
          category,
          content,
          source + "#" + key,
          now,
        );
      }
    }
  }
  // Preserve imported whiteboards as editable boards without overwriting an existing canvas.
  const tabs = unpack(payload.whiteboardTabs);
  const active = unpack(payload.whiteboardActiveTab);
  if (
    Array.isArray(tabs) &&
    tabs.length &&
    tabs.every(
      (t) =>
        t &&
        typeof t === "object" &&
        typeof t.id === "string" &&
        Array.isArray(t.objects) &&
        Array.isArray(t.history),
    ) &&
    !(await db.get(
      "SELECT id FROM materials WHERE id=?",
      "tool-state-whiteboard",
    ))
  ) {
    const selected =
      typeof active === "string" && tabs.some((t) => t.id === active)
        ? active
        : tabs[0].id;
    await db.run(
      "INSERT INTO materials (id,kind,title,category_id,content,source,updated_at) VALUES (?,?,?,?,?,?,?)",
      "tool-state-whiteboard",
      "tool-state",
      "whiteboard",
      "aws",
      JSON.stringify({ tabs, activeTabId: selected }),
      source,
      now,
    );
  }
  await db.run("UPDATE imports SET record_count=? WHERE id=?", count, iid);
  await activity(db, "import", iid, { source, keys: count });
  return { duplicate: false, count };
}
