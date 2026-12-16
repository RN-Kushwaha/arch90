import { activeSource } from "@/features/subjects/study-visibility";
import { subjects } from "@/features/subjects/catalog";
import type { Query, Store } from "@/lib/db/store";
import { includePublicBooks } from "@/features/ebook-reader/catalog";
import { decodeTags } from "@/lib/db/decode-tags";
import { searchQuestions } from "@/features/knowledge-bank/questions";
import { getMocks } from "@/features/mock-interviews/mocks";
import { getSettings } from "@/features/settings/preferences";
import { assessmentGroups, readAssessmentRatings } from "@/features/assessment/ratings";
import type { Topic } from "@/features/checklist/types";
import type { Flashcard } from "@/features/flashcards/types";
import type { Material } from "@/features/library/types";
import type { Snapshot } from "./types";

export async function recentNotifications(db: Query) {
  return await db.all("SELECT id, channel, status, message, created_at FROM notifications ORDER BY created_at DESC, id DESC LIMIT 50") as Snapshot["notifications"];
}

export async function getSnapshot(
  db: Store,
  now = new Date(),
  compact = false,
  page?: string,
): Promise<Snapshot> {
  return db.read((query) => readSnapshot(query, now, compact, page));
}

async function readSnapshot(
  db: Query,
  now: Date,
  compact: boolean,
  page?: string,
): Promise<Snapshot> {
  const wants = (...pages: string[]) => !page || pages.includes(page);
  const topics = !wants("dashboard", "checklist", "my-roadmap")
    ? []
    : decodeTags<Topic>(
        await db.all(`SELECT * FROM topics WHERE ${activeSource} ORDER BY completed,priority,title`),
      );
  const questions = wants("knowledge") ? await searchQuestions(db) : [];
  const cards = !wants("flashcards")
    ? []
    : decodeTags<Flashcard>(
        await db.all(
          `SELECT q.*,f.id AS card_id,f.repetitions,f.ease_factor,f.interval_days,f.next_review_at,f.version FROM flashcards f JOIN questions q ON q.id=f.question_id WHERE q.${activeSource} ORDER BY q.revision_priority DESC,f.next_review_at,q.id`,
        ),
      );
  const due = wants("flashcards")
    ? cards.filter((c) => c.next_review_at <= now.toISOString())
    : [];
  const dueCount = wants("flashcards")
    ? due.length
    : Number(
        (
          await db.get(
            `SELECT count(*) AS n FROM flashcards JOIN questions q ON q.id=question_id WHERE q.${activeSource} AND next_review_at<=?`,
            now.toISOString(),
          )
        )?.n ?? 0,
      );
  const firstDue =
    due[0]?.category_id ??
    (page === "dashboard" && dueCount
      ? ((
          await db.get(
            `SELECT q.category_id FROM flashcards f JOIN questions q ON q.id=f.question_id WHERE q.${activeSource} AND f.next_review_at<=? ORDER BY q.revision_priority DESC,f.next_review_at,q.id LIMIT 1`,
            now.toISOString(),
          )
        )?.category_id as Topic["category_id"] | undefined)
      : undefined);
  const weakTags = !wants("dashboard")
    ? []
    : ((await db.all(
        `SELECT j.value AS tag, SUM(CASE WHEN i.self_score<=2 THEN 1 ELSE 0 END) AS misses,COUNT(*) AS attempts FROM mock_items i JOIN mocks m ON m.id=i.mock_id JOIN json_each(i.tags) j WHERE m.submitted_at IS NOT NULL GROUP BY j.value HAVING misses>0 ORDER BY CAST(misses AS REAL)/COUNT(*) DESC,misses DESC LIMIT 24`,
      )) as Snapshot["weakTags"]);
  const settings = await getSettings(db);
  let remaining = settings.daily_minutes;
  const plan: Snapshot["plan"] = [];
  if (dueCount && firstDue) {
    const minutes = Math.min(10, remaining);
    plan.push({
      title: `Recall ${Math.min(dueCount, Math.floor(minutes / 2))} due concepts`,
      reason: "Retrieval before rereading; explain the idea in your own words.",
      minutes,
      href: "/flashcards",
      category_id: firstDue,
    });
    remaining -= minutes;
  }
  const catalog = wants("subjects","assessment","dashboard") ? await subjects(db) : undefined;
  const priorities = new Map(catalog?.flatMap(s => s.guides.map(id => ["learning-track:" + id.slice(6), s.priority] as const)));
  const candidates = (!wants("dashboard") ? [] : topics)
    .filter((t) => !t.completed)
    .sort((a, b) => {
      const weight = (t: Topic) =>
        (priorities.get(t.source) ?? 2) * 20 + t.priority * 10 -
        (t.due_at && t.due_at < now.toISOString() ? 30 : 0) -
        t.tags.filter((tag) => weakTags.some((w) => w.tag === tag)).length * 15;
      return weight(a) - weight(b);
    });
  const seen = new Set<string>();
  while (remaining >= 5 && candidates.length) {
    const index = candidates.findIndex((t) => !seen.has(t.category_id));
    if (index < 0) seen.clear();
    const [topic] = candidates.splice(index < 0 ? 0 : index, 1);
    seen.add(topic.category_id);
    const minutes = Math.min(10, remaining);
    remaining -= minutes;
    plan.push({
      title: topic.title,
      reason:
        topic.due_at && topic.due_at < now.toISOString()
          ? "Overdue topic"
          : topic.tags.some((tag) => weakTags.some((w) => w.tag === tag))
            ? "Revisit a weak concept from your mock results"
            : "Practice a trade-off and one production failure mode",
      minutes,
      href: "/checklist?category=" + topic.category_id,
      category_id: topic.category_id,
    });
  }
  const count = async (table: string) =>
    ((await db.get(`SELECT count(*) AS n FROM ${table}`)) as { n: number }).n;
  const filters: Record<string, string[]> = {
    documents: ["note", "document"],
    videos: ["video"],
    "ebook-reader": ["book","tool-state-bookshelf"],
    "my-roadmap": ["guide"],
    guides: ["guide"],
    assessment: ["guide", "tool-state-assessment"],
    whiteboard: ["tool-state-whiteboard"],
    diagrams: ["tool-state-diagrams"],
  };
  const filter =
    page && Object.hasOwn(filters, page) ? filters[page] : undefined;
  const wantsMaterials =
    Boolean(filter) ||
    wants("library", "quick-notes", "bookmarks");
  const clause = filter
    ? `WHERE kind IN (${filter.map(() => "?").join(",")}) OR id IN (${filter.map(() => "?").join(",")})`
    : page
      ? "WHERE kind NOT IN ('tool-state','archived-guide')"
      : "";
  const materials = wantsMaterials
    ? ((await db.all(
        `SELECT id, kind, title, category_id, CASE WHEN kind='book' AND json_valid(content) THEN json_remove(content, '$.pdfBase64') ELSE content END AS content, source, updated_at, version FROM materials ${clause} ORDER BY updated_at DESC`,
        ...(filter ? [...filter, ...filter] : []),
      )) as unknown as Material[])
    : [];
  const groups = page === "assessment" ? assessmentGroups(materials.filter((m) => m.kind === "guide")).filter(group =>
    !group.id.startsWith("starter-") || !catalog?.some(s => s.archived && (s.id === group.category || (s.id === "node.js" && group.category === "node")))) : undefined;
  const assessmentRatings = groups
    ? await readAssessmentRatings(
        db,
        groups,
        materials.find((material) => material.id === "tool-state-assessment"),
      )
    : undefined;
  const guideChapters = (await db.all(
    "SELECT substr(id, 7) AS slug, title FROM materials WHERE kind='guide' AND id LIKE 'guide-%' ORDER BY CAST(title AS INTEGER), title",
  )) as Snapshot["guideChapters"];
  return {
    topics,
    questions,
    cards,
    materials: page === "ebook-reader" ? includePublicBooks(materials) : materials,
    guideChapters,
    subjects: wants("subjects","assessment") ? catalog : undefined,
    subjectVersion: wants("subjects","assessment") ? Number((await db.get("SELECT version FROM materials WHERE id='subject-catalog'"))?.version ?? -1) : undefined,
    assessmentGroups: groups,
    assessmentRatings,
    mocks: wants("dashboard", "mocks") ? await getMocks(db, compact) : [],
    completedMocks: !wants("dashboard", "mocks")
      ? 0
      : Number(
          (
            await db.get(
              "SELECT count(*) AS n FROM mocks WHERE submitted_at IS NOT NULL",
            )
          )?.n ?? 0,
        ),
    weakTags,
    settings,
    dueCount,
    now: now.toISOString(),
    plan,
    activity: page
      ? []
      : ((await db.all(
          "SELECT * FROM activity ORDER BY created_at DESC LIMIT 100",
        )) as Snapshot["activity"]),
    notifications: wants("settings") ? await recentNotifications(db) : [],
    imports: !wants("settings")
      ? []
      : ((await db.all(
          "SELECT * FROM imports ORDER BY created_at DESC",
        )) as Snapshot["imports"]),
    legacy: {
      sources: wants("settings") ? await count("legacy_sources") : 0,
      commits: wants("settings") ? await count("legacy_commits") : 0,
      records: wants("settings") ? await count("legacy_records") : 0,
    },
    slackConfigured: Boolean(process.env.SLACK_WEBHOOK_URL),
  };
}
