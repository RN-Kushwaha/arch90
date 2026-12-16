import { withStudyDevice } from "@/features/activity-history/record";
import {
  restoreStreamedSnapshot,
  snapshotBackupId,
  streamSnapshot,
} from "@/features/backup/snapshot-stream";
import { requireApiAccess } from "@/lib/auth/access";
import { NextRequest } from "next/server";
import { readUpload, discardUpload } from "@/features/file-uploads/chunks";
import { maxUpload } from "@/features/file-uploads/limits";
import { z } from "zod";
import { getStore, isHosted } from "@/lib/db/store";
import { runServerlessReminders } from "@/features/reminders/slack";
import { execute } from "@/features/study-workspace/mutations";
import { getSnapshot, recentNotifications } from "@/features/study-workspace/snapshot";
import { mockDetail, mockHistory } from "@/features/mock-interviews/mocks";
import { publicBooks } from "@/features/ebook-reader/catalog";
import { InputError } from "@/lib/http/input-error";
import { restoreData } from "@/features/backup/snapshots";
import { searchQuestions } from "@/features/knowledge-bank/questions";
import { notify } from "@/features/reminders/local-worker";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
let importingLegacyFile = false;
export async function GET(request: NextRequest) {
  const denied = await requireApiAccess();
  if (denied) return denied;
  try {
    const params = request.nextUrl.searchParams;
    const store = getStore();
    const view = params.get("view");
    if (view === "export" || view === "restore-backup") {
      const backupId =
        view === "restore-backup"
          ? await snapshotBackupId(store, params.get("id") ?? undefined)
          : undefined;
      const rows = params.get("format") === "rows";
      return new Response(
        streamSnapshot(store, backupId, rows ? "rows" : "json"),
        {
          headers: {
            ...headers,
            "Content-Type": rows ? "application/x-ndjson" : "application/json",
            "Content-Disposition": `attachment; filename="arch90-backup.${rows ? "jsonl" : "json"}"`,
          },
        },
      );
    }
    if (view === "mock")
      return jsonResponse(await mockDetail(store, params.get("id") ?? ""), {
        headers,
      });
    if (view === "mocks") {
      const offset = Number(params.get("offset") ?? 0);
      if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1_000_000)
        throw new InputError("Invalid page.");
      return jsonResponse(await mockHistory(store, offset), { headers });
    }
    if (!params.has("view")) {
      const snapshot = await getSnapshot(
        store,
        new Date(),
        true,
        params.get("page") || undefined,
      );
      if (isHosted())
        snapshot.hostedReminders =
          process.env.ARCH90_CRON_MODE === "hourly" ? "hourly" : "daily";
      return jsonResponse(snapshot, { headers });
    }
    return await store.read(async (db) => {
      if (view === "book") {
        const id = params.get("id") ?? "";
        const book = await db.get(
          "SELECT id,title,version,json_remove(content,'$.pdfBase64') AS content FROM materials WHERE id=? AND kind='book'",
          id,
        ) ?? publicBooks().find((item) => item.id === id);
        if (!book) throw new InputError("Book not found.", 404);
        const { fileUrl, bookmarks, lastPage } = JSON.parse(String(book.content));
        if (typeof fileUrl !== "string" ||
            (!/^\/(?!\/)[^?#\\]*\.pdf$/i.test(fileUrl) && fileUrl !== "/api/pdf?id=" + id)) {
          throw new InputError("This book has no local PDF attached.", 422);
        }
        return jsonResponse({ id, title: book.title, version: book.version, fileUrl,
          bookmarks: Array.isArray(bookmarks) ? bookmarks : [], lastPage: Number(lastPage) || 1 }, { headers });
      }
      if (view === "notifications") return jsonResponse(await recentNotifications(db), { headers });
      if (view === "suggest") {
        const query = (params.get("q") ?? "").trim().slice(0, 500);
        const matches = /[\p{L}\p{N}]/u.test(query) && query.length >= 2
          ? await searchQuestions(db, query, "", "", 6)
          : [];
        return jsonResponse(matches.map(({ id, question, category_id }) => ({
          id, question, category_id,
        })), { headers });
      }
      if (view === "search")
        return jsonResponse(
          await searchQuestions(
            db,
            (params.get("q") || "").slice(0, 500),
            params.get("tag") || "",
            params.get("category") || "",
          ),
          { headers },
        );
      if (view === "learning-history") {
        const reviews = await db.all(`SELECT r.id,r.rating,r.created_at,r.explanation,q.question
          FROM reviews r JOIN flashcards f ON f.id=r.card_id JOIN questions q ON q.id=f.question_id
          ORDER BY r.created_at DESC`);
        const activity = await db.all(`SELECT a.id,a.kind,a.detail,a.created_at,coalesce(m.title,t.title) AS title
          FROM activity a LEFT JOIN materials m ON a.entity_id=m.id LEFT JOIN topics t ON a.entity_id=t.id
          WHERE a.kind IN ('topic','mock-submit','reading','video-progress') ORDER BY a.created_at DESC`);
        return jsonResponse({reviews,activity},{headers});
      }
      if (params.get("view") === "history")
        return jsonResponse(
          {
            commits: await db.all(
              "SELECT * FROM legacy_commits ORDER BY date DESC",
            ),
            reviews: await db.all(
              "SELECT r.*,q.question FROM reviews r JOIN flashcards f ON f.id=r.card_id JOIN questions q ON q.id=f.question_id ORDER BY r.created_at DESC",
            ),
            activity: await db.all(
              "SELECT * FROM activity ORDER BY created_at DESC",
            ),
          },
          { headers },
        );
      if (params.get("view") === "versions")
        return jsonResponse(
          await db.all(
            "SELECT * FROM material_versions WHERE material_id=? ORDER BY id DESC",
            params.get("id") || "",
          ),
          { headers },
        );
      if (params.get("view") === "legacy")
        return jsonResponse(
          {
            sources: await db.all(
              "SELECT path,encoding FROM legacy_sources ORDER BY path",
            ),
            records: await db.all(
              "SELECT * FROM legacy_records ORDER BY created_at",
            ),
          },
          { headers },
        );
      if (params.get("view") === "source")
        return jsonResponse(
          (await db.get(
            "SELECT * FROM legacy_sources WHERE path=?",
            params.get("path") || "",
          )) || null,
          { headers },
        );
      return jsonResponse(null, { status: 404, headers });
    });
  } catch (error) {
    return failure(error);
  }
}
export async function POST(request: NextRequest) {
  return withStudyDevice(request, () => handlePost(request));
}

async function handlePost(request: NextRequest) {
  const denied = await requireApiAccess();
  if (denied) return denied;
  try {
    const origin = request.headers.get("origin");
    if (origin) {
      const parsed = new URL(origin);
      if (
        !["http:", "https:"].includes(parsed.protocol) ||
        parsed.host !== request.headers.get("host")
      )
        throw new InputError("Cross-origin writes are not allowed", 403);
    }
    const body = JSON.parse(await readRequestText(request));
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new InputError("Expected a JSON object.");
    if (body.action === "restore" || body.action === "restore-rows")
      requireLocalRestore();
    const store = getStore();
    const uploadId =
      typeof body.uploadId === "string" ? body.uploadId : undefined;
    if (body.action === "restore-rows") {
      if (!uploadId) throw new InputError("Restore upload is missing.");
      return jsonResponse(await restoreStreamedSnapshot(store, uploadId), {
        headers,
      });
    }
    if (uploadId) {
      if (importingLegacyFile)
        throw new InputError(
          "Another file is being imported. Please retry shortly.",
          429,
        );
      importingLegacyFile = true;
      try {
        const payload = JSON.parse(
          (await readUpload(store, uploadId, maxUpload)).toString("utf8"),
        );
        if (payload?.action === "restore") requireLocalRestore();
        const result =
          payload?.action === "restore"
            ? await restoreData(payload.payload, store)
            : await execute(payload, store);
        await discardUpload(store, uploadId);
        return jsonResponse(result, { headers });
      } finally {
        importingLegacyFile = false;
      }
    }
    if (body.action === "notification-test") {
      if (!isHosted())
        return jsonResponse({ results: await notify(true) }, { headers });
      const result = await runServerlessReminders(store, {
        webhook: process.env.SLACK_WEBHOOK_URL,
        test: true,
      });
      return jsonResponse(
        { results: [{ channel: "slack", ...result }] },
        { headers },
      );
    }
    const result =
      body.action === "restore"
        ? await restoreData(body.payload, store)
        : await execute(body, store);
    return jsonResponse(result, { headers });
  } catch (error) {
    return failure(error);
  }
}
function requireLocalRestore() {
  if (isHosted()) {
    throw new InputError(
      "Restore the snapshot to a new SQLite file with pnpm db:restore-jsonl, then import and verify it in Turso.",
      409,
    );
  }
}

async function readRequestText(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new InputError("Request body is missing.");
  const decoder = new TextDecoder();
  let size = 0;
  let output = "";
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) return output + decoder.decode();
      size += part.value.byteLength;
      if (size > 1024 * 1024) {
        await reader.cancel();
        throw new InputError(
          "Send large requests through the upload endpoint.",
          413,
        );
      }
      output += decoder.decode(part.value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}
// Stream downloads through Vercel instead of returning a buffered response
// subject to its function response size limit.
function jsonResponse(data: unknown, options: ResponseInit) {
  const json = JSON.stringify(data);
  let offset = 0;
  return new Response(
    new ReadableStream<Uint8Array>({
      pull(controller) {
        if (offset === json.length) return controller.close();
        let end = Math.min(json.length, offset + 64 * 1024);
        if (end < json.length && /[\uD800-\uDBFF]/.test(json[end - 1])) end++;
        controller.enqueue(new TextEncoder().encode(json.slice(offset, end)));
        offset = end;
      },
    }),
    {
      ...options,
      headers: { ...options.headers, "Content-Type": "application/json" },
    },
  );
}
function failure(error: unknown) {
  if (error instanceof z.ZodError)
    return jsonResponse(
      {
        error: error.issues
          .map((i) => i.path.join(".") + ": " + i.message)
          .join("; "),
      },
      { status: 400, headers },
    );
  if (error instanceof InputError)
    return jsonResponse(
      { error: error.message },
      { status: error.status, headers },
    );
  if (error instanceof SyntaxError)
    return jsonResponse({ error: "Invalid JSON" }, { status: 400, headers });
  console.error("Arch90 database operation failed", error);
  return jsonResponse(
    {
      error: "The database operation failed. No partial transaction was saved.",
    },
    { status: 500, headers },
  );
}
