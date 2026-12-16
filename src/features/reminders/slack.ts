import { activeSource } from "@/features/subjects/study-visibility";
import { randomUUID } from "node:crypto";
import { getSettings } from "@/features/settings/preferences";
import type { Store } from "@/lib/db/store";

type Sender = (webhook: string, message: string) => Promise<void>;

async function sendSlack(webhook: string, message: string) {
  const url = new URL(webhook);
  if (
    url.protocol !== "https:" ||
    url.hostname !== "hooks.slack.com" ||
    url.port
  )
    throw new Error("Invalid Slack webhook");
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text: "Arch90: " + message }),
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("Slack delivery failed");
}

export async function runServerlessReminders(
  store: Store,
  options: {
    now?: Date;
    webhook?: string;
    send?: Sender;
    test?: boolean;
    dailySchedule?: boolean;
  } = {},
) {
  const now = options.now ?? new Date();
  const at = now.toISOString();
  const settings = await store.read(getSettings);
  if (!settings.slack_enabled)
    return { status: "disabled", message: "Slack reminders are disabled." };
  const webhook = options.webhook;
  if (!webhook)
    return { status: "unconfigured", message: "Slack webhook is missing." };

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: settings.timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const part = (name: string) => parts.find((p) => p.type === name)?.value;
  if (
    !options.test &&
    !options.dailySchedule &&
    Number(part("hour")) !== settings.reminder_hour
  )
    return {
      status: "outside-window",
      message: "Outside your configured reminder hour.",
    };
  const date = [part("year"), part("month"), part("day")].join("-");
  const id = randomUUID();
  const claim = await store.write(async (db) => {
    const due = await db.get(
      `SELECT count(*) AS n FROM flashcards JOIN questions q ON q.id=question_id WHERE q.${activeSource} AND next_review_at<=?`,
      at,
    );
    const overdue = await db.get(
      `SELECT count(*) AS n FROM topics WHERE ${activeSource} AND completed=0 AND due_at IS NOT NULL AND due_at<=?`,
      at,
    );
    const cards = Number(due?.n),
      topics = Number(overdue?.n);
    if (!options.test && !cards && !topics)
      return {
        status: "nothing-due",
        message: "No flashcards or topics are due.",
      };
    if (!options.test) {
      const existing = await db.get(
        "SELECT id FROM reminder_runs WHERE id IN (?,?)",
        `serverless:${date}:slack`,
        `${date}:${settings.reminder_hour}:${settings.timezone}:slack`,
      );
      if (existing)
        return {
          status: "already-claimed",
          message: "A reminder was already attempted today.",
        };
      await db.run(
        "INSERT INTO reminder_runs VALUES (?,?)",
        `serverless:${date}:slack`,
        at,
      );
    }
    const message = `${options.test ? "Test notification. " : ""}${cards} flashcards and ${topics} overdue topics await.`;
    await db.run(
      "INSERT INTO notifications VALUES (?,?,?,?,?)",
      id,
      "slack",
      "pending",
      message,
      at,
    );
    return { status: "pending", message };
  });
  if (claim.status !== "pending") return claim;

  let status = "submitted";
  let message = claim.message;
  try {
    await (options.send ?? sendSlack)(webhook, message);
  } catch {
    status = "failed";
    message += " Slack delivery failed.";
  }
  await store.write((db) =>
    db.run(
      "UPDATE notifications SET status=?,message=? WHERE id=?",
      status,
      message,
      id,
    ),
  );
  return { status, message };
}
