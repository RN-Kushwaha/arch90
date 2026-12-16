import type { Question } from "@/features/knowledge-bank/types";

export interface Flashcard extends Question {
  card_id: string;
  repetitions: number;
  ease_factor: number;
  interval_days: number;
  next_review_at: string;
  version: number;
}
