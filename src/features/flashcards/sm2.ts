export type Rating = "again" | "hard" | "good" | "easy";
export interface Schedule {
  repetitions: number;
  ease_factor: number;
  interval_days: number;
}
// SM-2 quality scale: failure=1, difficult recall=3, good recall=4, perfect recall=5.
export function scheduleReview(
  previous: Schedule,
  rating: Rating,
  now = new Date(),
) {
  const q = { again: 1, hard: 3, good: 4, easy: 5 }[rating];
  if (q === undefined) throw new Error("Unknown rating");
  const ease_factor = Math.max(
    1.3,
    previous.ease_factor + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02),
  );
  const repetitions = q < 3 ? 0 : previous.repetitions + 1;
  const interval_days =
    q < 3 || repetitions === 1
      ? 1
      : repetitions === 2
        ? 6
        : Math.ceil(previous.interval_days * previous.ease_factor);
  return {
    repetitions,
    ease_factor: Number(ease_factor.toFixed(4)),
    interval_days,
    next_review_at: new Date(
      now.getTime() + interval_days * 86400000,
    ).toISOString(),
  };
}
