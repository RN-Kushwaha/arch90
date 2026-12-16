import original from "./original-study-content.json";
import { timestamp, type DB } from "@/lib/db/sqlite";
import { hash } from "@/lib/ids";
import { categoryFor } from "@/features/study-workspace/categories";
import type { CategoryId } from "@/features/study-workspace/categories";
import { defaultRubric } from "@/features/knowledge-bank/rubric";
import { scenarios } from "./interview-scenarios";

function insertQuestion(
  db: DB,
  q: {
    id: string;
    category_id: CategoryId;
    question: string;
    answer?: string;
    tradeoffs?: string;
    failure_modes?: string;
    rubric?: string;
    tags: string[];
    source: string;
  },
) {
  const now = timestamp();
  const result = db
    .prepare(
      "INSERT OR IGNORE INTO questions (id,category_id,question,answer,tradeoffs,failure_modes,rubric,tags,source,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
    )
    .run(
      q.id,
      q.category_id,
      q.question,
      q.answer || "",
      q.tradeoffs || "",
      q.failure_modes || "",
      q.rubric || defaultRubric,
      JSON.stringify(q.tags),
      q.source,
      now,
      now,
    );
  if (q.answer)
    db.prepare(
      "INSERT OR IGNORE INTO flashcards (id,question_id,next_review_at) VALUES (?,?,?)",
    ).run("card-" + q.id, q.id, now);
  return result.changes;
}
export function seedStudyContent(db: DB) {
  const id = "repository-main-8570209-v1";
  return db.transaction(() => {
    if (db.prepare("SELECT id FROM imports WHERE id=?").get(id)) return 0;
    const now = timestamp();
    let count = 0;
    db.prepare("INSERT INTO imports VALUES (?,?,?,?)").run(
      id,
      "Repository baseline: main@8570209",
      0,
      now,
    );
    for (const s of original.sources)
      db.prepare("INSERT INTO legacy_sources VALUES (?,?,?)").run(
        s.path,
        s.encoding,
        s.content,
      );
    for (const c of original.history)
      db.prepare("INSERT INTO legacy_commits VALUES (?,?,?,?)").run(
        c.sha,
        c.date,
        c.author,
        c.message,
      );
    for (const [slug, g] of Object.entries(original.guides)) {
      const category = categoryFor(slug);
      db.prepare(
        "INSERT INTO materials (id,kind,title,category_id,content,source,updated_at) VALUES (?,?,?,?,?,?,?)",
      ).run(
        "guide-" + slug,
        "guide",
        g.title,
        category,
        JSON.stringify(g, null, 2),
        "src/lib/guides-data.ts#" + slug,
        now,
      );
      count++;
      for (const skill of g.skills) {
        db.prepare(
          "INSERT INTO topics (id,category_id,title,notes,source,tags,updated_at) VALUES (?,?,?,?,?,?,?)",
        ).run(
          "legacy-" + slug + "-" + skill.id,
          category,
          skill.name,
          g.description + "\n\nPractice: " + g.poc,
          "legacy-guide:" + slug,
          JSON.stringify([slug]),
          now,
        );
        count++;
      }
      for (const question of g.interviewQuestions)
        count += insertQuestion(db, {
          id: "legacy-" + hash(slug + question).slice(0, 20),
          category_id: category,
          question,
          tags: [slug, "imported"],
          source: "legacy-guide:" + slug,
        });
    }
    for (const collection of original.collections) {
      db.prepare("INSERT INTO legacy_records VALUES (?,?,?,?,?)").run(
        hash(collection.source + collection.name),
        id,
        collection.source + "#" + collection.name,
        JSON.stringify(collection.items),
        now,
      );
      const records = collection.items as unknown as Record<string, unknown>[];
      for (const item of records) {
        if (collection.name === "initialDecksData") continue;
        const rid =
          "legacy-" + hash(collection.name + String(item.id)).slice(0, 20);
        if (collection.name === "initialCardsData") {
          const deck = String(item.deckId);
          const c =
            deck === "deck-1" ? "node" : deck === "deck-2" ? "react" : "aws";
          count += insertQuestion(db, {
            id: rid,
            category_id: c,
            question: String(item.question),
            answer: String(item.answer),
            tags: ["imported", "foundations"],
            source: collection.source,
          });
        } else {
          const kind =
            collection.name === "initialNotes"
              ? "note"
              : collection.name === "initialDocuments"
                ? "document"
                : collection.name === "initialVideoResources"
                  ? "video"
                  : "resource";
          const title = String(item.title || item.name || "Imported material");
          count += db
            .prepare(
              "INSERT OR IGNORE INTO materials (id,kind,title,category_id,content,source,updated_at) VALUES (?,?,?,?,?,?,?)",
            )
            .run(
              rid,
              kind,
              title,
              categoryFor(String(item.category || title)),
              typeof item.content === "string"
                ? item.content
                : JSON.stringify(item, null, 2),
              collection.source,
              now,
            ).changes;
        }
      }
    }
    for (const book of original.books) {
      db.prepare(
        "INSERT INTO materials (id,kind,title,category_id,content,source,updated_at) VALUES (?,?,?,?,?,?,?)",
      ).run(
        "book-" + book.id,
        "book",
        book.title,
        "aws",
        JSON.stringify(book, null, 2),
        "src/lib/books.ts",
        now,
      );
      count++;
    }
    scenarios.forEach(
      ([category, question, answer, tradeoffs, failure_modes, tags], index) => {
        const qid = "scenario-" + (index + 1);
        count += insertQuestion(db, {
          id: qid,
          category_id: category,
          question,
          answer,
          tradeoffs,
          failure_modes,
          tags,
          source: "Arch90 Technical Lead curriculum v1",
        });
        db.prepare(
          "INSERT INTO topics (id,category_id,title,priority,notes,source,tags,updated_at) VALUES (?,?,?,?,?,?,?,?)",
        ).run(
          "topic-" + qid,
          category,
          question,
          1,
          "Practice aloud. State assumptions, compare options, explain failure modes, and propose validation.",
          "Arch90 curriculum",
          JSON.stringify(tags),
          now,
        );
        count++;
      },
    );
    db.prepare("UPDATE imports SET record_count=? WHERE id=?").run(count, id);
    return count;
  }).immediate();
}
