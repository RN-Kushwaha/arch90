import type { CategoryId } from "./categories";
import type { Topic } from "@/features/checklist/types";
import type { Question } from "@/features/knowledge-bank/types";
import type { Flashcard } from "@/features/flashcards/types";
import type { Material } from "@/features/library/types";
import type { Mock } from "@/features/mock-interviews/types";
import type { Settings } from "@/features/settings/types";

import type { AssessmentGroup } from "@/features/assessment/ratings";

export interface Snapshot {
  subjects?: import("@/features/subjects/catalog").Subject[];
  subjectVersion?: number;
  topics: Topic[];
  questions: Question[];
  cards: Flashcard[];
  materials: Material[];
  guideChapters: { slug: string; title: string }[];
  assessmentGroups?: AssessmentGroup[];
  assessmentRatings?: Record<string, number>;
  mocks: Mock[];
  completedMocks?: number;
  weakTags: { tag: string; misses: number; attempts: number }[];
  activity: {
    id: string;
    kind: string;
    entity_id: string;
    detail: string;
    created_at: string;
  }[];
  notifications: {
    id: string;
    channel: string;
    status: string;
    message: string;
    created_at: string;
  }[];
  imports: {
    id: string;
    source: string;
    record_count: number;
    created_at: string;
  }[];
  legacy: { sources: number; commits: number; records: number };
  plan: {
    title: string;
    reason: string;
    minutes: number;
    href: string;
    category_id: CategoryId;
  }[];
  settings: Settings;
  dueCount: number;
  hostedReminders?: "daily" | "hourly";
  slackConfigured: boolean;
  now: string;
}
