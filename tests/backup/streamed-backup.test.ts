import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdtempSync, openSync, closeSync, readSync, writeSync, statSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { createClient } from "@libsql/client";
import Database from "better-sqlite3";
import { createStudyFixture } from "../database/seeded-study-fixture";
import { streamSnapshot, restoreStreamedSnapshot } from "@/features/backup/snapshot-stream";
import { hostedStore } from "@/lib/db/store";
import { chunkSize, maxUpload } from "@/features/file-uploads/limits";
import { storePart } from "@/features/file-uploads/chunks";
import { restoreToNewFile } from "../../scripts/backup/restore-snapshot";

const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
test("a 112 MiB streamed archive restores twelve full-size PDFs without the legacy JSON limit", async () => {
  const dir = mkdtempSync(join(tmpdir(), "arch90-large-"));
  const sourcePath = join(dir, "source.sqlite");
  const targetPath = join(dir, "target.sqlite");
  const archive = join(dir, "backup.jsonl");
  const original = createStudyFixture(new Database(sourcePath));
  const expected: string[] = [];
  try {
    const insert = original.prepare(
      "INSERT INTO materials (id,kind,title,category_id,content,source,updated_at) VALUES (?,'book',?,'aws',?,'test',?)",
    );
    for (let i = 0; i < 12; i++) {
      const bytes = Buffer.alloc(7 * 1024 * 1024, i);
      bytes.write("%PDF-1.7");
      const pdfBase64 = bytes.toString("base64");
      expected.push(digest(pdfBase64));
      insert.run(
        "large-pdf-" + i,
        "PDF " + i,
        JSON.stringify({ pdfBase64 }),
        new Date().toISOString(),
      );
    }
  } finally {
    original.close();
  }
  createStudyFixture(new Database(targetPath)).close();
  const source = createClient({ url: pathToFileURL(sourcePath).href });
  const target = createClient({ url: pathToFileURL(targetPath).href });
  const store = hostedStore(target);
  try {
    const output = openSync(archive, "w");
    try {
      const reader = streamSnapshot(hostedStore(source)).getReader();
      try {
        for (;;) {
          const chunk = await reader.read();
          if (chunk.done) break;
          writeSync(output, chunk.value);
        }
      } finally {
        await reader.cancel();
      }
    } finally {
      closeSync(output);
    }
    const size = statSync(archive).size;
    assert.ok(size > maxUpload);
    const upload = randomUUID();
    const input = openSync(archive, "r");
    try {
      const block = Buffer.alloc(chunkSize);
      for (let offset = 0; offset < size; offset += chunkSize) {
        const length = Math.min(chunkSize, size - offset);
        assert.equal(readSync(input, block, 0, length, offset), length);
        await storePart(
          store,
          upload,
          offset / chunkSize,
          size,
          block.subarray(0, length),
        );
      }
    } finally {
      closeSync(input);
    }
    await restoreStreamedSnapshot(store, upload);
    await store.read(async (db) => {
      for (let i = 0; i < expected.length; i++) {
        const row = await db.get(
          "SELECT json_extract(content, '$.pdfBase64') AS bytes FROM materials WHERE id=?",
          "large-pdf-" + i,
        );
        assert.equal(digest(String(row?.bytes)), expected[i]);
      }
      assert.equal(
        (await db.get("SELECT count(*) AS n FROM upload_parts"))?.n,
        0,
      );
    });
    const recovered = join(dir, "offline.sqlite");
    await restoreToNewFile(archive, recovered);
    const offline = new Database(recovered, {
      readonly: true,
      fileMustExist: true,
    });
    try {
      const select = offline.prepare(
        "SELECT json_extract(content, '$.pdfBase64') AS bytes FROM materials WHERE id=?",
      );
      for (const [i, hash] of expected.entries())
        assert.equal(
          digest((select.get("large-pdf-" + i) as { bytes: string }).bytes),
          hash,
        );
    } finally {
      offline.close();
    }
    await assert.rejects(() => restoreToNewFile(archive, recovered), {
      code: "EEXIST",
    });
  } finally {
    source.close();
    target.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
