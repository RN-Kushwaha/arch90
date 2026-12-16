import { pruneExpiredUploads } from "@/features/file-uploads/chunks";
import { timingSafeEqual } from "node:crypto";
import { getStore, isHosted } from "@/lib/db/store";
import { runServerlessReminders } from "@/features/reminders/slack";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  const secret = process.env.CRON_SECRET;
  const expected = Buffer.from("Bearer " + (secret ?? ""));
  const received = Buffer.from(request.headers.get("authorization") ?? "");
  if (
    !secret ||
    expected.length !== received.length ||
    !timingSafeEqual(expected, received)
  )
    return Response.json({ error: "Unauthorized" }, { status: 401, headers });
  if (!isHosted())
    return Response.json(
      { error: "Hosted SQLite is not configured." },
      { status: 503, headers },
    );
  try {
    const store = getStore();
    await pruneExpiredUploads(store);
    const result = await runServerlessReminders(store, {
      webhook: process.env.SLACK_WEBHOOK_URL,
      dailySchedule: process.env.ARCH90_CRON_MODE !== "hourly",
    });
    return Response.json(result, {
      status: result.status === "failed" ? 502 : 200,
      headers,
    });
  } catch {
    return Response.json(
      { error: "Reminder check failed" },
      { status: 500, headers },
    );
  }
}
