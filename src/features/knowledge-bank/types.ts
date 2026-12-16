import type { CategoryId } from "@/features/study-workspace/categories";

export interface Question {
  id: string;
  category_id: CategoryId;
  question: string;
  answer: string;
  tradeoffs: string;
  failure_modes: string;
  rubric: string;
  tags: string[];
  source: string;
  revision_priority: number;
}
