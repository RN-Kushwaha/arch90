import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { createClient } from "@libsql/client";
import Database from "better-sqlite3";
import { createStudyFixture } from "./seeded-study-fixture";
import { execute } from "@/features/study-workspace/mutations";
import { hostedStore } from "@/lib/db/store";
import { probeHostedSearch, verifyHostedSnapshot } from "../../scripts/database/verify-schema-and-content";

test("libSQL migration verification detects same-name trigger drift and probes FTS without persisting writes", async () => {
  const dir = mkdtempSync(join(tmpdir(), "arch90-schema-"));
  const local = createStudyFixture(new Database(":memory:"));
  const file = join(dir, "copy.sqlite");
  await local.backup(file);
  const client = createClient({ url: pathToFileURL(file).href });
  const store = hostedStore(client);
  try {
    await verifyHostedSnapshot(local, store, () => {});
    await probeHostedSearch(store);
    await verifyHostedSnapshot(local, store, () => {});
    await client.executeMultiple(`DROP TRIGGER questions_ai;
      CREATE TRIGGER questions_ai AFTER INSERT ON questions BEGIN SELECT 1; END;`);
    await assert.rejects(
      () => verifyHostedSnapshot(local, store, () => {}),
      /schema:questions_ai/,
    );
    await assert.rejects(() => probeHostedSearch(store), /did not index/);
    assert.equal(
      (
        await client.execute(
          "SELECT count(*) AS n FROM questions WHERE source='verification'",
        )
      ).rows[0].n,
      0,
    );
  } finally {
    client.close();
    local.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
