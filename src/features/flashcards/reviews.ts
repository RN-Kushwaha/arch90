import { z } from "zod";
import { recordId } from "@/lib/http/validation";
import type { Query } from "@/lib/db/store";
import { activity } from "@/features/activity-history/record";
import { InputError } from "@/lib/http/input-error";
import { scheduleReview } from "./sm2";

export const reviewSchema = z.object({
  action: z.literal("review"),
  id: recordId,
  version: z.number().int().nonnegative(),
  request_id: z.string().uuid(),
  rating: z.enum(["again", "hard", "good", "easy"]),
  explanation: z.string().trim().min(1).max(15000),
});

export async function recordReview(db: Query, op: z.infer<typeof reviewSchema>, now: Date) {
  const already = (await db.get(
    "SELECT next_schedule FROM reviews WHERE id=? AND card_id=?",
    op.request_id,
    op.id,
  )) as { next_schedule: string } | undefined;
  if (already) return JSON.parse(already.next_schedule);
  const card = (await db.get(
    "SELECT * FROM flashcards WHERE id=?",
    op.id,
  )) as
    | {
        question_id: string;
        version: number;
        repetitions: number;
        ease_factor: number;
        interval_days: number;
        next_review_at: string;
      }
    | undefined;
  if (!card) throw new InputError("Flashcard not found", 404);
  if (card.version !== op.version)
    throw new InputError(
      "This card was reviewed in another tab. Refresh the queue.",
      409,
    );
  if (card.next_review_at > now.toISOString())
    throw new InputError("This card is not due yet.");
  const next = scheduleReview(card, op.rating, now);
  await db.run(
    "UPDATE flashcards SET repetitions=?,ease_factor=?,interval_days=?,next_review_at=?,version=version+1 WHERE id=?",
    next.repetitions,
    next.ease_factor,
    next.interval_days,
    next.next_review_at,
    op.id,
  );
  await db.run(
    "INSERT INTO reviews VALUES (?,?,?,?,?,?,?)",
    op.request_id,
    op.id,
    op.rating,
    op.explanation,
    JSON.stringify(card),
    JSON.stringify(next),
    now.toISOString(),
  );
  await db.run(
    "UPDATE questions SET revision_priority=? WHERE id=?",
    op.rating === "again" ? 1 : 0,
    card.question_id,
  );
  await activity(db, "review", op.id, {
    rating: op.rating,
    interval_days: next.interval_days,
  });
  return next;
}
