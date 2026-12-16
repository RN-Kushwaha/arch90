import { awsPractice } from "./aws-skills";
import { hash } from "@/lib/ids";
import type { Query } from "@/lib/db/store";

type Skill = { id: string; name: string };


export type AssessmentGroup = {
  id: string;
  title: string;
  category: string;
  skills: Skill[];
};

// Use curriculum skill IDs so ratings still apply when the guides are imported.
const starterGroups: AssessmentGroup[] = [
  {
    id: "react-frontend", title: "React architecture", category: "react",
    skills: [
      { id: "advanced-react-patterns", name: "Advanced React Patterns" },
      { id: "state-management", name: "State Management" },
    ],
  },
  {
    id: "nodejs-backend", title: "Node.js services", category: "node",
    skills: [
      { id: "advanced-nodejs", name: "Advanced Node.js (event loop, streams)" },
      { id: "scalable-frameworks", name: "Scalable Frameworks (NestJS, Fastify)" },
    ],
  },
  {
    id: "aws-core-architecture", title: "AWS architecture", category: "aws",
    skills: [
      { id: "vpc-networking", name: "VPC, Subnets, Routing" },
      { id: "iam-best-practices", name: "IAM Best Practices" },
      ...awsPractice.map(([name]) => ({ id: "study-" + hash("aws").slice(0, 20) + "-" + hash(name.toLowerCase()).slice(0, 16), name })),
    ],
  },
  {
    id: "leadership", title: "Engineering leadership", category: "leadership",
    skills: [
      { id: "tech-design-docs", name: "Tech Design Docs (TDD/RFC)" },
      { id: "architecture-diagrams-c4", name: "Architecture Diagrams (C4)" },
    ],
  },
];

export function assessmentGroups(guides: { id?: unknown; category_id?: unknown; title?: unknown; content?: unknown }[]) {
  const groups = guides.flatMap((guide) => {
    const skills = readGuideSkills(guide);
    return skills.length ? [{
      id: String(guide.id), title: String(guide.title), category: String(guide.category_id), skills,
    }] : [];
  }).sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }));
  const ids = new Set(groups.flatMap((group) => group.skills.map((skill) => skill.id)));
  for (const group of starterGroups) {
    const skills = group.skills.filter((skill) => !ids.has(skill.id));
    if (skills.length) groups.push({ ...group, id: "starter-" + group.id, skills });
  }
  return groups;
}

function readGuideSkills(guide: { content?: unknown }): Skill[] {
  try {
    const { skills } = JSON.parse(String(guide.content));
    return Array.isArray(skills)
      ? skills.filter((skill) => typeof skill?.id === "string" && typeof skill.name === "string")
      : [];
  } catch {
    return [];
  }
}

export async function readAssessmentRatings(
  db: Query,
  groups: AssessmentGroup[],
  saved?: { content?: unknown },
): Promise<Record<string, number>> {
  if (saved) return JSON.parse(String(saved.content));

  const names = new Map<string, string | null>();
  for (const group of groups) {
    for (const skill of group.skills) {
      const name = skill.name.trim().toLowerCase();
      const previous = names.get(name);
      names.set(name, previous === undefined || previous === skill.id ? skill.id : null);
    }
  }
  const rows = await db.all(
    "SELECT payload FROM legacy_records WHERE record_key='assessmentResults' ORDER BY created_at DESC,rowid DESC",
  );
  for (const row of rows) {
    // Browser imports carry a JSON string. Export files may carry the decoded array.
    let payload: unknown;
    try {
      payload = JSON.parse(String(row.payload));
      if (typeof payload === "string") payload = JSON.parse(payload);
    } catch {
      continue;
    }
    if (!Array.isArray(payload)) continue;
    const ratings: Record<string, number> = {};
    for (const entry of payload) {
      if (typeof entry?.skillName !== "string" ||
          !Number.isInteger(entry.rating) || entry.rating < 1 || entry.rating > 5) continue;
      const id = names.get(entry.skillName.trim().toLowerCase());
      if (id) ratings[id] = entry.rating;
    }
    if (Object.keys(ratings).length) return ratings;
  }
  return {};
}
