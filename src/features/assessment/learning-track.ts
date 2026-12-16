import { awsPractice } from "./aws-skills";
import { InputError } from "@/lib/http/input-error";
import { z } from "zod";
import { hash } from "@/lib/ids";
import { timestamp } from "@/lib/db/sqlite";
import type { Query } from "@/lib/db/store";
import { insertQuestion } from "@/features/knowledge-bank/questions";
import { activity } from "@/features/activity-history/record";
import type { CategoryId } from "@/features/study-workspace/categories";

type Drill = readonly [skill: string, question: string, answer: string];
type Track = { category: CategoryId; exercise: string; drills: Drill[] };

const tracks: Record<string, Track> = {
  react: {
    category: "react", exercise: "Profile a slow list, isolate the expensive render, and measure again after the change.",
    drills: [
      ["Render performance", "When would memoizing a React component fail to reduce work?", "A new object or function prop on each render breaks shallow equality. Measure render cost first, then stabilize the relevant inputs or move state closer to its consumer."],
      ["State ownership", "Where should two sibling React controls keep state they must agree on?", "Place shared state in their nearest common owner and derive each view from it. Duplicating the value introduces synchronization and stale-state bugs."],
    ],
  },
  "node.js": {
    category: "node", exercise: "Stream a large file to a slow consumer and measure buffer growth with and without backpressure.",
    drills: [
      ["Backpressure", "What should a Node.js producer do when writable.write returns false?", "Pause production until drain fires, or use pipeline to coordinate flow and error handling. Continuing to write can grow buffers until the process runs out of memory."],
      ["Event loop latency", "Why can one CPU-heavy request delay unrelated Node.js requests?", "JavaScript callbacks share the event loop. Break up bounded work or move sustained CPU work to a worker, and monitor event-loop delay as well as throughput."],
    ],
  },
  aws: {
    category: "aws", exercise: "Trace a private service request through its route table, network controls, and IAM policy.",
    drills: [
      ["Network reachability", "How would you investigate a timeout from an application in a private subnet?", "Trace DNS resolution, route tables, security group rules, network ACLs and return traffic. Check whether the destination needs a NAT gateway or a private endpoint."],
      ["Least privilege", "How should an AWS workload obtain permission to read one S3 prefix?", "Give the workload an IAM role with temporary credentials. Scope object actions to the prefix ARN and separately constrain any required bucket listing."],
      ...awsPractice,
    ],
  },
  leadership: {
    category: "leadership", exercise: "Write a one-page decision record with constraints, alternatives, ownership and a rollback trigger.",
    drills: [
      ["Decision records", "How would you resolve disagreement over an expensive architecture change?", "Agree on constraints and success measures, document feasible alternatives, test the consequential uncertainty and record who owns the decision and when to revisit it."],
      ["Incremental delivery", "How would you migrate a critical service while preserving an exit path?", "Define compatibility boundaries and observable milestones. Move a small traffic slice first, compare behavior and rehearse rollback before increasing exposure."],
    ],
  },
  css: {
    category: "programming", exercise: "Build a two-column card at desktop widths and a single-column card at 320px. Test long text, keyboard focus and 200% zoom.",
    drills: [
      ["Cascade and specificity", "Why can a lower-specificity selector override a more specific one?", "Origin, importance and cascade layer precedence are evaluated before specificity. Inspect the winning declaration and layer in developer tools before increasing specificity."],
      ["Grid and intrinsic sizing", "Why can a grid column sized 1fr overflow when a card contains a long URL?", "An automatic minimum can preserve the intrinsic width of the content. Use minmax(0, 1fr) or min-width: 0 on the item, and allow the text itself to wrap."],
      ["Flexbox alignment", "Why does align-items: center change direction when flex-direction switches to column?", "align-items positions items on the cross axis. With column direction the main axis follows the block direction and the cross axis follows the inline direction."],
      ["Container queries", "How can the same card change layout in a sidebar independently of the viewport?", "Make a parent an inline-size query container and apply an @container rule to its descendants. Use a small-screen default so the card remains usable outside a query container."],
      ["Keyboard focus", "How would you keep a custom button's focus visible without showing a ring after every pointer click?", "Use a native button and style :focus-visible with a contrasting outline and offset. Test keyboard navigation, forced colors and clipping by surrounding containers."],
    ],
  },
  python: {
    category: "programming",
    exercise: "Build a log summarizer that reads a file one line at a time. Measure peak memory on a small file and a large one.",
    drills: [
      ["Generators", "How can a Python process summarize a file larger than its available memory?", "Iterate over the file and yield parsed records one at a time. Keep bounded aggregates. A generator saves little memory if its caller collects every record into a list."],
      ["Concurrency", "How would you overlap many HTTP requests in Python without overwhelming the upstream?", "Use asynchronous I/O with a semaphore to cap in-flight requests. Set timeouts and a retry budget. CPU-bound work inside the event loop still stalls other requests."],
      ["Resource management", "How do you guarantee a Python file handle closes if parsing raises an exception?", "Open the file inside a with block. The context manager runs its exit method on both normal return and exception, releasing the handle."],
    ],
  },
  rust: {
    category: "programming",
    exercise: "Write a Rust CLI that counts words from borrowed input. Return parsing errors with Result and test an invalid input.",
    drills: [
      ["Ownership and borrowing", "When should a Rust function take &str instead of String?", "Borrow &str when the function only needs to read text during the call. Take String when ownership must move to the function. A borrowed result cannot outlive its input."],
      ["Error handling", "How should a Rust CLI report malformed user input without panicking?", "Return Result from the parser, propagate errors with ?, and translate errors into a message and exit code at the CLI boundary. Reserve panic for broken internal assumptions."],
      ["Shared state", "Does Arc alone make a mutable counter safe to update from multiple Rust threads?", "Arc shares ownership, not synchronized mutation. Use an atomic for an independent counter, or Arc with a Mutex when several fields must change together."],
    ],
  },
};

export const learningTrackSchema = z.object({
  action: z.literal("learning-track"), subject: z.string().trim().min(1).max(60),
  skills: z.array(z.string().trim().min(1).max(80)).max(8).default([]),
});

type TrackInput = z.infer<typeof learningTrackSchema>;
const subjectKey = (op: TrackInput) => op.subject.normalize("NFKC").toLowerCase();
const presetFor = (key: string) => Object.hasOwn(tracks, key) ? tracks[key] : undefined;

export async function prepareDrills(op: TrackInput, existingSkills: string[]): Promise<Drill[]> {
  const preset = presetFor(subjectKey(op));
  const drills = [...(preset?.drills ?? [])];
  const known = new Set([...existingSkills, ...drills.map(([name]) => name)].map(name => name.toLowerCase()));
  const requested = op.skills.filter(name => !known.has(name.toLowerCase()));
  if (!requested.length && (preset || existingSkills.some(name => !["Core concepts", "Practical application", "Trade-offs"].includes(name)))) return drills;
  if (!(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY))
    throw new InputError("This subject or additional skill needs Gemini. Configure GEMINI_API_KEY, or add your own question and answer in Knowledge bank.", 422);
  try {
    const { getFlows } = await import("@/features/ai/genkit");
    const generated = await getFlows().curriculum({ subject: op.subject, skills: requested });
    if (requested.some(name => !generated.some(item => item.skill.toLowerCase() === name.toLowerCase())))
      throw new Error("The generated curriculum omitted a requested skill.");
    return [...drills, ...generated.map(({ skill, question, answer }): Drill => [skill, question, answer])];
  } catch {
    throw new InputError("Could not generate study questions. Try again or add a scenario in Knowledge bank.", 502);
  }
}

export async function createLearningTrack(db: Query, op: TrackInput, drills: Drill[], key: string, id: string, priority: number) {
  const slug = id.slice(6);
  const preset = presetFor(key);
  const existing = await db.get("SELECT content FROM materials WHERE id=?", id);
  const category = preset?.category ?? "programming";
  await db.run("INSERT OR IGNORE INTO categories VALUES ('programming','Programming and technical skills')");
  const guide = existing ? JSON.parse(String(existing.content)) : {
    subjectPriority: priority, title: op.subject, description: "Interview practice for " + op.subject,
    poc: preset?.exercise ?? `Build a small example using ${op.subject}. Record an alternative design and test one failure case.`,
    skills: [], whatToLearn: [], interviewQuestions: [], resources: [],
    mastery: 0, proTip: "", additionalTopics: [],
  };
  let added = 0;
  for (const [name, question, answer] of drills) {
    const skillId = slug + "-" + hash(name.toLowerCase()).slice(0, 16);
    if (guide.skills.some((skill: {id: string}) => skill.id === skillId)) continue;
    guide.skills.push({ id: skillId, name });
    guide.whatToLearn.push(name);
    guide.interviewQuestions.push(question);
    await db.run("INSERT INTO topics (id,category_id,title,notes,source,tags,updated_at) VALUES (?,?,?,?,?,?,?)",
      skillId, category, op.subject + " · " + name, question, "learning-track:" + slug, JSON.stringify([key]), timestamp());
    await insertQuestion(db, { id: skillId, category_id: category, question, answer, tags: [key, name], source: "learning-track:" + slug });
    added++;
  }
  if (added) {
    await db.run(`INSERT INTO materials (id,kind,title,category_id,content,source,updated_at) VALUES (?,'guide',?,?,?,'learning-track',?)
      ON CONFLICT(id) DO UPDATE SET content=excluded.content,version=materials.version+1,updated_at=excluded.updated_at`,
      id, guide.title, category, JSON.stringify(guide), timestamp());
    await activity(db, "learning-track", id, { subject: guide.title, skillsAdded: added });
  }
  return { id, added };
}
