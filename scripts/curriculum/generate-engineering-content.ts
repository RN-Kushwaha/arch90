import "dotenv/config";
import { getDB } from "@/lib/db/sqlite";
import { createHostedClient, hostedStore, isHosted, localStore } from "@/lib/db/store";
import { loadEngineeringPack } from "./load-engineering-pack";

async function main() {
  const args = process.argv.slice(2);
  if (args.some(arg => arg !== "--hosted")) throw new Error("Usage: pnpm db:add-engineering-content [--hosted]");
  if (args.includes("--hosted")) {
    if (!isHosted()) throw new Error("Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN for --hosted.");
    const client = createHostedClient();
    try { console.log(await loadEngineeringPack(hostedStore(client))); }
    finally { client.close(); }
  } else {
    if (isHosted()) throw new Error("Hosted configuration detected. Use --hosted explicitly, or unset hosted variables for a local import.");
    const db = getDB();
    try { console.log(await loadEngineeringPack(localStore(db))); }
    finally { db.close(); }
  }
}
main().catch(error => {
  console.error(error instanceof Error ? error.message : "Content generation failed.");
  process.exitCode = 1;
});
