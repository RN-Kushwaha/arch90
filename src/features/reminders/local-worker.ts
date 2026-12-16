import { activeSource } from "@/features/subjects/study-visibility";
import notifier from "node-notifier";
import { randomUUID } from "node:crypto";
import { getDB, timestamp, type DB } from "@/lib/db/sqlite";
import { localStore } from "@/lib/db/store";
import { getSettings } from "@/features/settings/preferences";

async function deliver(db: DB, channel: "desktop" | "slack", message: string) {
  const id = randomUUID();
  db.prepare("INSERT INTO notifications VALUES (?,?,?,?,?)").run(
    id,
    channel,
    "pending",
    message,
    timestamp(),
  );
  try {
    if (channel === "desktop") {
      await new Promise<void>((resolve, reject) => {
        const desktop =
          process.platform === "darwin"
            ? new notifier.NotificationCenter()
            : notifier;
        const timeout = setTimeout(() => {
          reject(
            new Error(
              "Desktop notifier timed out. Check macOS notification permissions.",
            ),
          );
          if ("clearAll" in desktop && typeof desktop.clearAll === "function")
            desktop.clearAll();
        }, 8000);
        desktop.notify(
          {
            title: "Arch90 · Time to recall",
            message,
            sound: false,
            timeout: 5,
            ...(process.platform === "darwin" ? { actions: ["Dismiss"] } : {}),
          },
          (error) => {
            clearTimeout(timeout);
            if (error && /permission|not allowed/i.test(error.message))
              reject(
                new Error(
                  "Desktop notifier permissions are blocked. Allow terminal-notifier in macOS System Settings > Notifications.",
                ),
              );
            else if (error) reject(error);
            else resolve();
          },
        );
      });
    } else {
      if (!process.env.SLACK_WEBHOOK_URL)
        throw new Error("SLACK_WEBHOOK_URL is not configured");
      const response = await fetch(process.env.SLACK_WEBHOOK_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: "Arch90: " + message }),
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok)
        throw new Error("Slack returned HTTP " + response.status);
    }
    db.prepare("UPDATE notifications SET status=? WHERE id=?").run(
      "submitted",
      id,
    );
    return {
      channel,
      status: "submitted",
      message:
        channel === "desktop"
          ? "Submitted to the desktop notifier; OS permissions control display."
          : "Slack accepted the alert.",
    };
  } catch (error) {
    // Do not persist errors that might contain a secret webhook URL.
    const detail =
      error instanceof Error &&
      /^(SLACK_WEBHOOK_URL|Slack returned|Desktop notifier)/.test(error.message)
        ? error.message
        : "Notification failed. Check channel configuration and permissions.";
    db.prepare("UPDATE notifications SET status=?,message=? WHERE id=?").run(
      "failed",
      message + " · " + detail,
      id,
    );
    return { channel, status: "failed", message: detail };
  }
}
export async function notify(test = false, db = getDB(), now = new Date()) {
  const settings = await localStore(db).read(getSettings);
  const due = (
    db
      .prepare(`SELECT count(*) AS n FROM flashcards JOIN questions q ON q.id=question_id WHERE q.${activeSource} AND next_review_at<=?`)
      .get(now.toISOString()) as { n: number }
  ).n;
  const overdue = (
    db
      .prepare(
        `SELECT count(*) AS n FROM topics WHERE ${activeSource} AND completed=0 AND due_at IS NOT NULL AND due_at<=?`,
      )
      .get(now.toISOString()) as { n: number }
  ).n;
  if (!test && !due && !overdue) return [];
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: settings.timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: string) =>
    parts.find((p) => p.type === type)?.value || "";
  if (!test && Number(part("hour")) !== settings.reminder_hour) return [];
  const run = `${part("year")}-${part("month")}-${part("day")}:${settings.reminder_hour}:${settings.timezone}`;
  const channels = (["desktop", "slack"] as const).filter((c) =>
    c === "desktop" ? settings.desktop_enabled : settings.slack_enabled,
  );
  const message = test
    ? `Test notification. ${due} cards are due; ${overdue} topics are overdue.`
    : `${due} flashcards and ${overdue} overdue topics await. Explain one concept aloud, then check your answer.`;
  const results = [];
  for (const channel of channels) {
    if (
      !test &&
      !db
        .prepare("INSERT OR IGNORE INTO reminder_runs VALUES (?,?)")
        .run(run + ":" + channel, timestamp()).changes
    )
      continue;
    results.push(await deliver(db, channel, message));
  }
  return results;
}
