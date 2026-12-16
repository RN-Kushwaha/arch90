import type { CategoryId } from "@/features/study-workspace/categories";

export interface MockItem {
  question_id: string;
  category_id: CategoryId;
  prompt: string;
  tags: string[];
  response: string;
  self_score: number | null;
  answer?: string;
  rubric?: string;
  failure_modes?: string;
  tradeoffs?: string;
}
export type MockDraft = Pick<MockItem, "question_id" | "response" | "self_score">;

export interface MockSaveResult {
  id: string;
  version: number;
  expired: boolean;
  submitted: boolean;
  items: MockDraft[];
}
export interface Mock {
  id: string;
  version: number;
  started_at: string;
  expires_at: string;
  submitted_at: string | null;
  score: number | null;
  items: MockItem[];
}
