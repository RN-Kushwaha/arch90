import { InputError } from "@/lib/http/input-error";
import type { Query, Store } from "@/lib/db/store";
import { chunkSize, maxSnapshotUpload } from "@/features/file-uploads/limits";

const validId = (id: string) =>
  /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id);

export function requireSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.headers.get("host"))
    throw new InputError("Cross-origin writes are not allowed.", 403);
}

export async function storePart(
  store: Store,
  id: string,
  part: number,
  total: number,
  bytes: Buffer,
) {
  if (
    !validId(id) ||
    !Number.isInteger(part) ||
    part < 0 ||
    !Number.isInteger(total) ||
    total < 1 ||
    total > maxSnapshotUpload ||
    part * chunkSize >= total ||
    bytes.length !== Math.min(chunkSize, total - part * chunkSize)
  )
    throw new InputError("Invalid upload part.");
  await store.write(async (db) => {
    await db.run(`CREATE TABLE IF NOT EXISTS upload_parts (
      id TEXT NOT NULL, part INTEGER NOT NULL, total INTEGER NOT NULL,
      created_at INTEGER NOT NULL, content BLOB NOT NULL, PRIMARY KEY (id, part)
    )`);
    const now = Date.now();
    if (part === 0)
      await db.run(
        "DELETE FROM upload_parts WHERE created_at < ?",
        now - uploadExpiryMs,
      );
    const size = await db.get(
      "SELECT COALESCE(sum(length(content)),0) AS n FROM upload_parts WHERE NOT (id=? AND part=?)",
      id,
      part,
    );
    if (Number(size?.n ?? 0) + bytes.length > 2 * maxSnapshotUpload)
      throw new InputError(
        "Temporary upload storage is full. Retry after current uploads finish.",
        429,
      );
    await db.run(
      "INSERT OR REPLACE INTO upload_parts VALUES (?,?,?,?,?)",
      id,
      part,
      total,
      now,
      bytes,
    );
  });
}

export async function* uploadChunks(db: Query, id: string, limit: number) {
  if (!validId(id)) throw new InputError("Invalid upload reference.");
  const first = await db.get(
    "SELECT total, created_at FROM upload_parts WHERE id=? AND part=0",
    id,
  );
  if (!first || Number(first.created_at) < Date.now() - uploadExpiryMs)
    throw new InputError("Upload has expired. Please upload it again.");
  const total = Number(first.total);
  if (total > limit) throw new InputError("Upload is too large.", 413);
  let next = 0;
  const count = Math.ceil(total / chunkSize);
  for (let start = 0; start < count; start += 4) {
    const rows = await db.all(
      "SELECT part,total,content FROM upload_parts WHERE id=? AND part>=? AND part<? ORDER BY part",
      id,
      start,
      start + 4,
    );
    for (const row of rows) {
      const bytes = Buffer.from(row.content as ArrayBuffer);
      if (
        row.part !== next ||
        row.total !== total ||
        bytes.length !== Math.min(chunkSize, total - next * chunkSize)
      )
        throw new InputError("Upload is incomplete. Please retry.");
      next++;
      yield { total, bytes };
    }
  }
  if (next !== count)
    throw new InputError("Upload is incomplete. Please retry.");
}

export function readUpload(store: Store, id: string, limit: number) {
  return store.read(async (db) => {
    let output: Buffer | undefined;
    let offset = 0;
    for await (const { total, bytes } of uploadChunks(db, id, limit)) {
      output ??= Buffer.allocUnsafe(total);
      offset += bytes.copy(output, offset);
    }
    if (!output) throw new InputError("Upload is incomplete. Please retry.");
    return output;
  });
}

export async function discardUpload(store: Store, id: string) {
  try {
    await store.write((db) =>
      db.run("DELETE FROM upload_parts WHERE id=?", id),
    );
  } catch {
    /* Expired parts are removed when the next upload starts. */
  }
}

const uploadExpiryMs = 60 * 60 * 1000;

export async function pruneExpiredUploads(store: Store) {
  await store.write(async (db) => {
    if (await db.get("SELECT 1 FROM sqlite_schema WHERE name='upload_parts'"))
      await db.run(
        "DELETE FROM upload_parts WHERE created_at < ?",
        Date.now() - uploadExpiryMs,
      );
  });
}
