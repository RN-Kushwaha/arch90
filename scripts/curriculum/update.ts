import "dotenv/config";
import { readFile } from "node:fs/promises";
import { updateCurriculum } from "@/features/content-import/update-curriculum";
import { getDB } from "@/lib/db/sqlite";
import { createHostedClient, hostedStore, isHosted, localStore } from "@/lib/db/store";

async function main() {
  const [file] = process.argv.slice(2);
  if (!file) throw new Error("Usage: pnpm db:update-content path/to/updates.json");
  const content: unknown = JSON.parse(await readFile(file, "utf8"));
  if (isHosted()) {
    const client = createHostedClient();
    try {
      console.log(await updateCurriculum(hostedStore(client), content));
    } finally {
      client.close();
    }
  } else {
    const db = getDB();
    try {
      console.log(await updateCurriculum(localStore(db), content));
    } finally {
      db.close();
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Content update failed.");
  process.exitCode = 1;
});
