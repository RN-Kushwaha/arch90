import { z } from "zod";
import type { Query } from "@/lib/db/store";
import { activity } from "@/features/activity-history/record";
import type { Settings } from "./types";

export const settingsSchema = z.object({
  daily_minutes: z.number().int().min(10).max(240),
  timezone: z.string().refine((value) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, "Use a valid IANA timezone"),
  reminder_hour: z.number().int().min(0).max(23),
  desktop_enabled: z.boolean(),
  slack_enabled: z.boolean(),
});

export const settingsUpdateSchema = z.object({ action: z.literal("settings"), settings: settingsSchema.partial() });

export async function getSettings(db: Query): Promise<Settings> {
  return JSON.parse(
    (
      (await db.get("SELECT payload FROM settings WHERE id=1")) as {
        payload: string;
      }
    ).payload,
  );
}

export async function updateSettings(db: Query, op: z.infer<typeof settingsUpdateSchema>) {
  if (Object.keys(op.settings).length) {
    await db.run(
      "UPDATE settings SET payload=json_patch(payload, ?) WHERE id=1",
      JSON.stringify(op.settings),
    );
    await activity(db, "settings", "1", op.settings);
  }
  return { ok: true };
}
