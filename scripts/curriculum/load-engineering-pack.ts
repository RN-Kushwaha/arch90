import type { Store } from "@/lib/db/store";
import { timestamp } from "@/lib/db/sqlite";
import { insertQuestion, questionCreateSchema } from "@/features/knowledge-bank/questions";
import type { Guide } from "@/features/roadmap/guide-types";
import { modules, packId } from "./packs/engineering-interviews-v1";

export const recallRubric = "Score 0–5: correct core concept (2), explain the mechanism (1), give a concrete example or alternative (1), name a relevant limitation or failure (1).";
export const scenarioRubric = "Score 0–5: clarify requirements and evidence (1), propose a workable action or design (1), compare a viable alternative (1), handle failure and ownership (1), define verification and outcome (1).";

export function loadEngineeringPack(store: Store) {
  return store.write(async (db) => {
    const now = timestamp();
    const counts = { questions: 0, flashcards: 0, topics: 0, guides: 0, questionnaires: 0 };
    for (const module of modules) {
      const slug = `${packId}-${module.slug}`;
      const source = `learning-track:${slug}`;
      for (const item of module.drills) {
        const id = `${slug}-${item.slug}`;
        const question = questionCreateSchema.parse({
          action: "question", category_id: module.category, ...item,
          tags: [packId, module.category, item.mode, module.slug, item.skill.toLowerCase()],
        });
        const hadCard = await db.get("SELECT id FROM flashcards WHERE question_id=?", id);
        counts.questions += await insertQuestion(db, {
          ...question, id, source,
          rubric: item.mode === "recall" ? recallRubric : scenarioRubric,
        });
        if (!hadCard) counts.flashcards++;
        counts.topics += (await db.run(
          "INSERT OR IGNORE INTO topics (id,category_id,title,notes,source,tags,updated_at) VALUES (?,?,?,?,?,?,?)",
          id, module.category, item.skill, item.question, source, JSON.stringify(question.tags), now,
        )).changes;
      }
      const guide: Guide = {
        subject: ({ node: "Node.js", react: "React", aws: "AWS", leadership: "Leadership", programming: "Programming" })[module.category],
        title: module.title, description: module.description, mastery: 0,
        whatToLearn: module.lessons, poc: `${module.exercise} Extension: ${module.extension}`,
        skills: module.drills.map(item => ({ id: `${slug}-${item.slug}`, name: item.skill })),
        proTip: "Attempt the questionnaire before revealing answers. Revisit weak concepts with active recall, then repeat the practical exercise with a failure injected.",
        additionalTopics: [module.extension],
        interviewQuestions: module.drills.map(item => item.question), resources: module.resources,
      };
      counts.guides += (await db.run(
        "INSERT OR IGNORE INTO materials (id,kind,title,category_id,content,source,updated_at) VALUES (?,'guide',?,?,?,'learning-track',?)",
        `guide-${slug}`, module.title, module.category, JSON.stringify(guide), now,
      )).changes;
    }
    for (const category of ["node", "react", "aws", "leadership"] as const) {
      const sections = modules.filter(module => module.category === category);
      const items = sections.flatMap(module => module.drills);
      const title = `${category === "node" ? "Node.js" : category === "react" ? "React" : category === "aws" ? "AWS" : "Leadership"}: practice questionnaire and answer key`;
      const content = [title,
        "Allow 45 minutes: 10 minutes for five recall questions, 25 minutes for five scenarios, and 10 minutes for review. Answer closed-book first. For leadership, use a real example when available and label hypothetical responses. These are open-response practice questions, not a certification exam.",
        "RECALL RUBRIC: " + recallRubric,
        "SCENARIO RUBRIC: " + scenarioRubric,
        ...items.map((item, i) => `${i + 1}. [${item.mode}] ${item.question}`),
        "STOP: complete your responses before reading the answer key below.",
        "ANSWER KEY — worked examples; other justified approaches can earn full credit.",
        ...items.map((item, i) => `${i + 1}. ${item.skill}\n${item.answer}\nTradeoffs: ${item.tradeoffs}\nFailure modes: ${item.failure_modes}`),
        "REVIEW: score each response from 0 to 5, for a total out of 50. As a practice heuristic, revisit any answer scoring 0–2, correct one misconception, and schedule another closed-book attempt. A high self-score alone does not establish interview readiness. Repeat one practical exercise and record evidence of its result.",
        "FURTHER READING", ...sections.flatMap(module => module.resources.map(ref => `${ref.name}: ${ref.url}`)),
      ].join("\n\n");
      counts.questionnaires += (await db.run(
        "INSERT OR IGNORE INTO materials (id,kind,title,category_id,content,source,updated_at) VALUES (?,'note',?,?,?,?,?)",
        `${packId}-${category}-questionnaire`, title, category, content, packId, now,
      )).changes;
    }
    return counts;
  });
}
