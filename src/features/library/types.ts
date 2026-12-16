import type { CategoryId } from "@/features/study-workspace/categories";

export interface Material {
  id: string;
  kind: string;
  title: string;
  category_id: CategoryId;
  content: string;
  source: string;
  updated_at: string;
  version: number;
}
