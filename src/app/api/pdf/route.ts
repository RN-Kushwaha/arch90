import { bookLabelsSchema } from "@/features/library/materials";
import { requireApiAccess } from "@/lib/auth/access";
import { randomUUID } from "node:crypto";
import { type NextRequest } from "next/server";
import { timestamp } from "@/lib/db/sqlite";
import { InputError } from "@/lib/http/input-error";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import { getStore, isHosted } from "@/lib/db/store";
import {
  discardUpload,
  readUpload,
  requireSameOrigin,
} from "@/features/file-uploads/chunks";

export const runtime = "nodejs";
const maxPdf = 7 * 1024 * 1024;

export async function GET(request: NextRequest) {
  const denied = await requireApiAccess();
  if (denied) return denied;
  const id = request.nextUrl.searchParams.get("id") ?? "";
  const store = getStore();
  const select = " FROM materials WHERE id=? AND kind='book'";
  const field = "json_extract(content, '$.pdfBase64')";
  const info = await store.read((db) => db.get(
    `SELECT length(${field}) AS length, title, substr(${field}, -2) AS tail${select}`, id,
  ));
  if (!info?.length) return new Response("PDF not found", { status: 404 });
  const padding = String(info.tail).endsWith("==") ? 2 : Number(String(info.tail).endsWith("="));
  const size = Number(info.length) / 4 * 3 - padding;
  const headers = new Headers({
    "Content-Type": "application/pdf",
    "Content-Disposition": "inline; filename*=UTF-8''" + encodeURIComponent(String(info.title).replace(/\.pdf$/i, "") + ".pdf").replace(/['()*]/g, c => "%" + c.charCodeAt(0).toString(16)),
    "Cache-Control": "private, no-store", "Accept-Ranges": "bytes", "X-Content-Type-Options": "nosniff",
  });
  let start = 0;
  let end = size - 1;
  const range = request.headers.get("Range");
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/i.exec(range);
    if (match && (match[1] || match[2])) {
      start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
      if (match[1] && match[2]) end = Math.min(end, Number(match[2]));
    } else {
      start = size;
    }
    if (start > end || !Number.isSafeInteger(start)) {
      headers.set("Content-Range", `bytes */${size}`);
      return new Response(null, { status: 416, headers });
    }
    headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  }
  headers.set("Content-Length", String(end - start + 1));
  let offset = start;
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = Math.min(offset + 192 * 1024, end + 1);
      const firstGroup = Math.floor(offset / 3);
      const chars = (Math.ceil(next / 3) - firstGroup) * 4;
      const row = await store.read((db) => db.get(
        `SELECT substr(${field}, ?, ?) AS chunk${select}`, firstGroup * 4 + 1, chars, id,
      ));
      if (!row?.chunk) throw new Error("PDF attachment is unavailable.");
      const bytes = Buffer.from(String(row.chunk), "base64");
      controller.enqueue(bytes.subarray(offset % 3, offset % 3 + next - offset));
      offset = next;
      if (offset > end) controller.close();
    },
  });
  return new Response(body, { status: range ? 206 : 200, headers });
}

export async function POST(request: Request) {
  const denied = await requireApiAccess();
  if (denied) return denied;
  try {
    requireSameOrigin(request);
    const store = getStore();
    let bytes: Buffer;
    let title: string;
    let category: unknown = "aws";
    let tags: unknown = [];
    let uploadId: string | undefined;
    if (request.headers.get("content-type")?.startsWith("application/json")) {
      const input = await request.json();
      category = input.category_id ?? category;
      tags = input.tags ?? tags;
      uploadId = String(input.uploadId ?? "");
      title = String(input.title ?? "")
        .trim()
        .slice(0, 200);
      bytes = await readUpload(store, uploadId, maxPdf);
    } else {
      const form = await request.formData();
      category = form.get("category_id") ?? category;
      tags = form.getAll("tags");
      const file = form.get("file");
      if (!(file instanceof File) || file.size > maxPdf)
        throw new InputError("Choose a PDF under 7 MB.");
      title = String(form.get("title") || file.name)
        .trim()
        .slice(0, 200);
      bytes = Buffer.from(await file.arrayBuffer());
    }
    if (bytes.subarray(0, 5).toString() !== "%PDF-")
      throw new InputError("The selected file is not a PDF.");
    if (!title) throw new InputError("Title is required.");
    const labels = bookLabelsSchema.pick({ category_id: true, tags: true }).safeParse({category_id: category, tags});
    if (!labels.success) throw new InputError("Choose a valid category and up to 16 tags of 48 characters each.");
    const id = randomUUID();
    const stem = title.replace(/\.pdf$/i, "").normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
    const filename = "upload-" + id + "-" + Array.from(stem).slice(0, 40).join("") + ".pdf";
    const localPath = isHosted() ? undefined : join(process.cwd(), "public", "pdf", filename);
    const content = JSON.stringify({
      localFileUrl: localPath ? "/pdf/" + encodeURIComponent(filename) : undefined,
      fileUrl: "/api/pdf?id=" + id,
      pdfBase64: bytes.toString("base64"),
      tags: [...new Set(labels.data.tags)],
      bookmarks: [],
      lastPage: 1,
    });
    if (localPath) {
      await mkdir(join(process.cwd(), "public", "pdf"), { recursive: true });
      await writeFile(localPath, bytes, { flag: "wx" });
    }
    try {
      await store.write(async (db) => {
        if (labels.data.category_id === "programming")
          await db.run("INSERT OR IGNORE INTO categories VALUES ('programming','Programming and technical skills')");
        await db.run(
          "INSERT INTO materials (id,kind,title,category_id,content,source,updated_at) VALUES (?,?,?,?,?,?,?)",
          id,
          "book",
          title,
          labels.data.category_id,
          content,
          "personal upload",
          timestamp(),
        );
      });
    } catch (cause) {
      if (localPath) await unlink(localPath);
      throw cause;
    }
    if (uploadId) await discardUpload(store, uploadId);
    return Response.json({ id, savedLocally: Boolean(localPath) });
  } catch (error) {
    if (error instanceof InputError)
      return Response.json({ error: error.message }, { status: error.status });
    return Response.json({ error: "Unable to save the PDF." }, { status: 500 });
  }
}
