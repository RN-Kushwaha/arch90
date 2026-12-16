import type { CategoryId } from "@/features/study-workspace/categories";

export interface Topic {
  id: string;
  category_id: CategoryId;
  title: string;
  priority: number;
  completed: number;
  notes: string;
  due_at: string | null;
  source: string;
  tags: string[];
  version: number;
}
