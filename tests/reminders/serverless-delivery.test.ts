import { hostedStore } from "@/lib/db/store";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@libsql/client";
import { runServerlessReminders } from "@/features/reminders/slack";
test("serverless reminder is idempotent and records delivery", async () => {
  const db = createClient({ url: "file::memory:" });
  await db.executeMultiple(
    `CREATE TABLE settings(id INTEGER PRIMARY KEY,payload TEXT NOT NULL);CREATE TABLE materials(id TEXT,kind TEXT);CREATE TABLE questions(id TEXT,source TEXT);INSERT INTO questions VALUES('q','personal');CREATE TABLE flashcards(next_review_at TEXT,question_id TEXT);CREATE TABLE topics(completed INTEGER,due_at TEXT,source TEXT);CREATE TABLE reminder_runs(id TEXT PRIMARY KEY,created_at TEXT);CREATE TABLE notifications(id TEXT PRIMARY KEY,channel TEXT,status TEXT,message TEXT,created_at TEXT);`,
  );
  await db.execute({
    sql: "INSERT INTO settings VALUES(1,?)",
    args: [
      JSON.stringify({
        timezone: "Asia/Kolkata",
        reminder_hour: 10,
        slack_enabled: true,
      }),
    ],
  });
  await db.execute("INSERT INTO flashcards VALUES('2026-01-01T00:00:00.000Z','q')");
  let calls = 0;
  const opts = {
    now: new Date("2026-12-02T05:00:00.000Z"),
    webhook: "https://hooks.slack.com/test",
    send: async () => {
      calls++;
    },
  };
  assert.equal(
    (await runServerlessReminders(hostedStore(db), opts)).status,
    "submitted",
  );
  assert.equal(
    (await runServerlessReminders(hostedStore(db), opts)).status,
    "already-claimed",
  );
  assert.equal(calls, 1);
  assert.equal(
    (await db.execute("SELECT status FROM notifications")).rows[0].status,
    "submitted",
  );
  db.close();
});
