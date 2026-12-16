import { z } from "zod";
import { categorySchema, recordId } from "@/lib/http/validation";
import type { Query } from "@/lib/db/store";
import { activity } from "@/features/activity-history/record";
import { timestamp } from "@/lib/db/sqlite";
import { InputError } from "@/lib/http/input-error";
import { publicBooks } from "@/features/ebook-reader/catalog";
import { randomUUID } from "node:crypto";
import type { Material } from "./types";

export const bookBookmarksSchema = z.object({
  action: z.literal("book-bookmarks"),
  id: recordId,
  version: z.number().int().nonnegative(),
  bookmarks: z
    .array(
      z.object({
        page: z.number().int().min(1).max(100000),
        label: z.string().trim().min(1).max(100),
      }),
    )
    .max(200),
});

export const bookLabelsSchema = z.object({
  action: z.literal("book-labels"), title: z.string().trim().min(1).max(200).optional(), id: recordId, version: z.number().int().nonnegative(),
  category_id: categorySchema, tags: z.array(z.string().trim().min(1).max(48)).max(16),
});
export const videoProgressSchema = z.object({
  action: z.literal("video-progress"), id: recordId, watched: z.boolean(), version: z.number().int().nonnegative(),
});
export async function saveVideoProgress(db: Query, op: z.infer<typeof videoProgressSchema>) {
  const row = await db.get("SELECT version,title FROM materials WHERE kind='video' AND id=?", op.id);
  if (!row || row.version !== op.version) throw new InputError("Video changed. Refresh and try again.", 409);
  await db.run("UPDATE materials SET content=json_set(content,'$.watched',json(?)),version=version+1,updated_at=? WHERE id=?",
    JSON.stringify(op.watched), timestamp(), op.id);
  await activity(db, "video-progress", op.id, { title: row.title, watched: op.watched });
  return { ok: true };
}

export const readingProgressSchema = z.object({
  action: z.literal("media-progress"),
  id: recordId,
  version: z.number().int().nonnegative(),
  page: z.number().int().min(1).max(100000),
});

export const createVideoSchema = z.object({
  action: z.literal("media-create"),
  kind: z.literal("video"),
  title: z.string().trim().min(1).max(200),
  content: z.string().max(10000),
});

export const materialSaveSchema = z.object({
  action: z.literal("material"),
  id: z.string().optional(),
  version: z.number().int().nonnegative().optional(),
  title: z.string().trim().min(1).max(200),
  category_id: categorySchema,
  content: z.string().max(100000),
  kind: z.enum(["note", "document"]),
});

export async function saveReadingProgress(db: Query, op: z.infer<typeof bookBookmarksSchema | typeof readingProgressSchema | typeof bookLabelsSchema>) {
  let book = await db.get(
    "SELECT version FROM materials WHERE id=? AND kind='book'",
    op.id,
  );
  if (!book && op.id.startsWith("public-pdf-")) {
    const entry = publicBooks().find((item) => item.id === op.id);
    if (entry) {
      await db.run(
        "INSERT INTO materials (id,kind,title,category_id,content,source,updated_at) VALUES (?,?,?,?,?,?,?)",
        entry.id, entry.kind, entry.title, entry.category_id, entry.content, entry.source, timestamp(),
      );
      book = { version: 0 };
    }
  }
  if (!book) throw new InputError("Book not found", 404);
  if (book.version !== op.version)
    throw new InputError(
      "Book changed in another tab. Reload before saving.",
      409,
    );
  if (op.action === "book-labels") {
    await db.run("UPDATE materials SET title=coalesce(?,title),category_id=?,content=json_set(content,'$.tags',json(?)),version=version+1,updated_at=? WHERE id=?",
      op.title ?? null, op.category_id, JSON.stringify([...new Set(op.tags)]), timestamp(), op.id);
    await activity(db, "pdf-labels", op.id, { category: op.category_id, tags: op.tags });
    return { ok: true };
  }
  const field =
    op.action === "book-bookmarks" ? "$.bookmarks" : "$.lastPage";
  const value = op.action === "book-bookmarks" ? op.bookmarks : op.page;
  // Existing versions with identical attachment bytes can refer to the
  // current book by fileUrl. Keep independently different payloads intact.
  await db.run(
    `UPDATE material_versions SET content=json_remove(content, '$.pdfBase64')
    WHERE material_id=? AND json_valid(content)
      AND json_extract(content, '$.fileUrl')=(SELECT json_extract(content, '$.fileUrl') FROM materials WHERE id=?)
      AND json_extract(content, '$.pdfBase64')=(SELECT json_extract(content, '$.pdfBase64') FROM materials WHERE id=?)`,
    op.id,
    op.id,
    op.id,
  );
  // The attachment is immutable. History stores the reading metadata only.
  await db.run(
    "INSERT INTO material_versions (material_id,content,title,created_at) SELECT id,json_remove(content, '$.pdfBase64'),title,? FROM materials WHERE id=?",
    timestamp(),
    op.id,
  );
  await db.run(
    "UPDATE materials SET content=json_set(content, ?, json(?)),version=version+1,updated_at=? WHERE id=?",
    field,
    JSON.stringify(value),
    timestamp(),
    op.id,
  );
  await activity(
    db,
    "reading",
    op.id,
    op.action === "book-bookmarks"
      ? "Updated bookmarks"
      : { page: op.page },
  );
  return { ok: true };
}

export async function addVideo(db: Query, op: z.infer<typeof createVideoSchema>) {
  const mid = randomUUID();
  const content = JSON.parse(op.content);
  const url = new URL(content.url);
  if (
    ![
      "youtube.com",
      "www.youtube.com",
      "m.youtube.com",
      "youtu.be",
    ].includes(url.hostname) ||
    url.protocol !== "https:"
  )
    throw new InputError("Use a valid HTTPS YouTube URL.");
  await db.run(
    "INSERT INTO materials (id,kind,title,category_id,content,source,updated_at) VALUES (?,?,?,?,?,?,?)",
    mid,
    op.kind,
    op.title,
    "aws",
    JSON.stringify(content),
    "personal",
    timestamp(),
  );
  await activity(db, "material", mid, "Added video");
  return { id: mid };
}

export async function saveMaterial(db: Query, op: z.infer<typeof materialSaveSchema>) {
  const mid = op.id || randomUUID();
  const previous = (await db.get(
    "SELECT * FROM materials WHERE id=?",
    mid,
  )) as Material | undefined;
  if (op.id && !previous) throw new InputError("Note not found", 404);
  if (previous) {
    if (op.version !== previous.version)
      throw new InputError(
        "This note changed in another tab. Refresh before saving.",
        409,
      );
    await db.run(
      "INSERT INTO material_versions (material_id,content,title,created_at) VALUES (?,?,?,?)",
      mid,
      previous.content,
      previous.title,
      timestamp(),
    );
    await db.run(
      "UPDATE materials SET title=?,category_id=?,content=?,kind=?,version=version+1,updated_at=? WHERE id=?",
      op.title,
      op.category_id,
      op.content,
      op.kind,
      timestamp(),
      mid,
    );
  } else
    await db.run(
      "INSERT INTO materials (id,kind,title,category_id,content,source,updated_at) VALUES (?,?,?,?,?,?,?)",
      mid,
      op.kind,
      op.title,
      op.category_id,
      op.content,
      "personal",
      timestamp(),
    );
  await activity(db, "material", mid, "Saved " + op.kind);
  return { id: mid };
}
