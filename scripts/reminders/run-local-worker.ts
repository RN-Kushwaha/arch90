import "dotenv/config";
import cron from "node-cron";
import { notify } from "@/features/reminders/local-worker";
import { isHosted } from "@/lib/db/store";

if (isHosted()) {
  console.error("Hosted reminders use the scheduled /api/cron/reminders endpoint.");
  process.exit(1);
}

const task = cron.schedule(
  "* * * * *",
  async () => {
    try {
      const results = await notify();
      if (results.length) console.log("Reminder attempt:", results);
    } catch (error) {
      console.error("Reminder check failed", error);
    }
  },
  { noOverlap: true },
);
console.log(
  "Arch90 reminder worker running. Settings and delivery history are stored in SQLite.",
);
void notify().catch(console.error);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    task.stop();
    process.exit(0);
  });
