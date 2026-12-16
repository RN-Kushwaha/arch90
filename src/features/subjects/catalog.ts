import { z } from "zod";
import { hash } from "@/lib/ids";
import type { Query } from "@/lib/db/store";
import { timestamp } from "@/lib/db/sqlite";
import { InputError } from "@/lib/http/input-error";

export interface Subject {
  id: string; name: string; aliases: string[]; priority: number; archived: boolean; guides: string[];
}

const defaults = [
  ["React", "ReactJS", "React.js"], ["Node.js", "Node", "NodeJS"],
  ["Python"], ["Rust"], ["CSS", "Cascading Style Sheets"], ["AWS", "Amazon Web Services"], ["Leadership"],
];
const normalize = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[.\s_-]+/g, "");
export const resolveSubject = (list: Subject[], name: string) =>
  list.find(s => [s.id,s.name,...s.aliases].some(a => normalize(a) === normalize(name)));
function subject(name: string, aliases: string[] = []): Subject {
  return { id: name.toLowerCase(), name, aliases, priority: 2, archived: false, guides: [] };
}

export async function subjects(db: Query) {
  const row = await db.get("SELECT content FROM materials WHERE id='subject-catalog'");
  const list: Subject[] = row ? JSON.parse(String(row.content)) : defaults.map(([name,...aliases]) => subject(name, aliases));
  const guides = await db.all("SELECT id,title,content FROM materials WHERE source='learning-track' AND kind IN ('guide','archived-guide') ORDER BY id");
  for (const entry of guides) {
    let title = String(entry.title);
    try {
      const guide = JSON.parse(String(entry.content));
      if (typeof guide.subject === "string" && guide.subject.trim()) title = guide.subject;
    } catch { /* Existing malformed guide records still use their stored title. */ }
    let match = resolveSubject(list, title);
    if (!match) { match = subject(title); list.push(match); }
    if (!match.guides.includes(String(entry.id))) match.guides.push(String(entry.id));
  }
  return list.sort((a,b) => a.priority-b.priority || a.name.localeCompare(b.name));
}

const name = z.string().trim().min(1).max(60);
export const subjectSchema = z.object({
  action: z.literal("subject-save"), id: name.optional(), name, aliases: z.array(name).max(24),
  priority: z.number().int().min(1).max(3), archived: z.boolean(),
  version: z.number().int(),
});
export async function saveSubject(db: Query, op: z.infer<typeof subjectSchema>) {
  const row = await db.get("SELECT version FROM materials WHERE id='subject-catalog'");
  if ((row?.version ?? -1) !== op.version) throw new InputError("Subjects changed on another device. Refresh to edit the latest list.",409);
  const list = await subjects(db);
  const item = op.id ? list.find(s=>s.id===op.id) : subject(op.name);
  if (!item) throw new InputError("Subject not found.",404);
  const aliases = [...new Set([...op.aliases, ...(item.name !== op.name ? [item.name] : [])])];
  for (const label of [op.name,...aliases]) {
    if (!normalize(label)) throw new InputError("Enter a recognizable subject name.");
    const owner = resolveSubject(list,label);
    if (owner && owner !== item) throw new InputError(label+" already belongs to "+owner.name+".",409);
  }
  Object.assign(item,{ name:op.name, aliases, priority:op.priority, archived:op.archived });
  if (!op.id) list.push(item);
  for (const id of item.guides) await db.run(
    "UPDATE materials SET kind=?,title=?,content=json_set(content,'$.title',?,'$.subjectPriority',?),version=version+1,updated_at=? WHERE id=?",
    op.archived ? "archived-guide" : "guide", op.name,op.name,op.priority,timestamp(),id);
  await db.run(`INSERT INTO materials (id,kind,title,category_id,content,source,updated_at) VALUES ('subject-catalog','tool-state','Subjects','aws',?,'subjects',?)
    ON CONFLICT(id) DO UPDATE SET content=excluded.content,version=materials.version+1,updated_at=excluded.updated_at`,JSON.stringify(list),timestamp());
  return {ok:true};
}
export function guideId(s: Subject) {
  const canonical = "guide-study-" + hash(s.id).slice(0,20);
  return s.guides.includes(canonical) ? canonical : s.guides[0] ?? canonical;
}
