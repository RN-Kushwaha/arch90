import "dotenv/config";
import Database from "better-sqlite3";
import { createClient } from "@libsql/client";
import { probeHostedSearch, verifyHostedSnapshot } from "./verify-schema-and-content";
import { hostedStore } from "@/lib/db/store";

async function main() {
  const snapshot = process.argv[2];
  const url = process.env.TURSO_DATABASE_URL;
  const token = process.env.TURSO_AUTH_TOKEN;
  if (!snapshot)
    throw new Error("Pass the exact SQLite backup file imported into Turso.");
  if (!url || !/^(libsql|https):\/\//.test(url) || !token)
    throw new Error("Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN.");

  const local = new Database(snapshot, { readonly: true, fileMustExist: true });
  const remote = createClient({ url, authToken: token });
  try {
    const store = hostedStore(remote);
    await verifyHostedSnapshot(local, store);
    if (process.argv.includes("--probe-search")) {
      await probeHostedSearch(store);
      console.log(
        "Hosted full-text insert, update and delete passed. Probe rolled back.",
      );
    }
    console.log(
      "Application data, schema objects, and sampled full-text search match the backup.",
    );
  } finally {
    local.close();
    remote.close();
  }
}
main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Verification failed");
  process.exitCode = 1;
});
