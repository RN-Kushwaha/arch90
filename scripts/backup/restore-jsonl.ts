import { restoreToNewFile } from "./restore-snapshot";

async function main() {
  const [input, target] = process.argv.slice(2);
  if (!input || !target)
    throw new Error(
      "Usage: pnpm db:restore-jsonl backup.jsonl /path/to/new.sqlite",
    );
  await restoreToNewFile(input, target);
  console.log("Verified standalone SQLite database:", target);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Restore failed.");
  process.exitCode = 1;
});
