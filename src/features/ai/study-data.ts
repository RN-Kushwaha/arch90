import { randomUUID } from "node:crypto";
import { assessmentGroups, readAssessmentRatings } from "@/features/assessment/ratings";
import { timestamp } from "@/lib/db/sqlite";
import { activity } from "@/features/activity-history/record";
import { InputError } from "@/lib/http/input-error";
import type { Query, Store } from "@/lib/db/store";
import {
  messageSchema,
  type Availability,
  type Message,
  type Roadmap,
} from "@/features/ai/contracts";

type ChatRow = {
  id: string;
  title: string;
  content: string;
  version: number;
  updated_at: string;
};
const originalChatId = "tool-state-ai-chat";
const chatFilter =
  "(source = 'ai-chat' OR id = 'tool-state-ai-chat') AND kind = 'tool-state'";

function messagesFrom(row: ChatRow) {
  const input: unknown = JSON.parse(row.content);
  if (!Array.isArray(input))
    throw new InputError("This conversation could not be opened.", 422);
  // Historical rows may contain longer responses. Preserve them and their SQLite content.
  return input.map((item) => {
    const next = messageSchema.safeParse(item);
    if (next.success) return next.data;
    if (
      item &&
      (item.role === "user" || item.role === "assistant") &&
      typeof item.content === "string"
    )
      return { role: item.role, content: item.content } as Message;
    throw new InputError(
      "This conversation contains an unsupported message.",
      422,
    );
  });
}

async function findChat(db: Query, id: string) {
  const row = await db.get(
    `SELECT id,title,content,version,updated_at FROM materials WHERE id=? AND ${chatFilter}`,
    id,
  );
  if (!row) throw new InputError("Conversation not found.", 404);
  return row as ChatRow;
}

export function listChats(store: Store) {
  return store.read((db) =>
    db.all(
      `SELECT id, CASE WHEN id=? AND title='ai-chat' THEN 'Previous conversation' ELSE title END AS title,
       version, updated_at FROM materials WHERE ${chatFilter} ORDER BY updated_at DESC, id LIMIT 100`,
      originalChatId,
    ),
  );
}

export function getChat(store: Store, id: string) {
  return store.read(async (db) => {
    const { content, ...chat } = await findChat(db, id);
    return { ...chat, messages: messagesFrom({ ...chat, content }) };
  });
}

export function newChat(store: Store, requestId: string) {
  const id = "ai-chat:" + requestId;
  return store.write(async (db) => {
    await db.run(
      "INSERT OR IGNORE INTO materials (id,kind,title,category_id,content,source,updated_at) VALUES (?,'tool-state','New conversation','aws','[]','ai-chat',?)",
      id,
      timestamp(),
    );
    const row = await findChat(db, id);
    return {
      id,
      title: row.title,
      version: row.version,
      messages: messagesFrom(row),
    };
  });
}

export function appendTurn(
  store: Store,
  input: {
    id: string;
    version: number;
    requestId: string;
    prompt: string;
    reply: Message;
  },
) {
  return store.write(async (db) => {
    const row = await findChat(db, input.id);
    const messages = messagesFrom(row);
    if (messages.some((msg) => msg.requestId === input.requestId))
      return { id: row.id, title: row.title, version: row.version, messages };
    if (row.version !== input.version)
      throw new InputError(
        "Conversation changed in another window. Reload it before sending again.",
        409,
      );
    const updated: Message[] = [
      ...messages,
      { role: "user", content: input.prompt },
      {
        ...input.reply,
        requestId: input.requestId,
      },
    ];
    const title = messages.length ? row.title : input.prompt.slice(0, 70);
    const changed = await db.run(
      "UPDATE materials SET content=?,title=?,version=version+1,updated_at=? WHERE id=? AND version=?",
      JSON.stringify(updated),
      title,
      timestamp(),
      input.id,
      input.version,
    );
    if (!changed.changes)
      throw new InputError(
        "Conversation changed. Reload it and try again.",
        409,
      );
    return {
      id: input.id,
      title,
      version: input.version + 1,
      messages: updated,
    };
  });
}

export function contextFor(messages: Message[]) {
  const result: { role: "user" | "model"; content: { text: string }[] }[] = [];
  let remaining = 18000;
  for (
    let pair = messages.length - 2;
    pair >= 0 && result.length < 12;
    pair -= 2
  ) {
    const user = messages[pair],
      assistant = messages[pair + 1];
    if (user.role !== "user" || assistant.role !== "assistant") break;
    const userText = user.content.slice(0, 3000);
    const answer = assistant.content.slice(0, 3000);
    if (userText.length + answer.length > remaining) break;
    result.unshift(
      { role: "user", content: [{ text: userText }] },
      { role: "model", content: [{ text: answer }] },
    );
    remaining -= userText.length + answer.length;
  }
  return result;
}

export function assessmentForAI(store: Store) {
  return store.read(async (db) => {
    const row = await db.get(
      "SELECT content FROM materials WHERE id='tool-state-assessment'",
    );
    const guides = await db.all(
      "SELECT id,title,category_id,content FROM materials WHERE kind='guide'",
    );
    const groups = assessmentGroups(guides);
    const raw = await readAssessmentRatings(db, groups, row);
    return groups
      .flatMap((group) =>
        group.skills.flatMap((skill) => {
          const rating = raw[skill.id];
          if (!Number.isInteger(rating) || rating < 1 || rating > 5) return [];
          return [{ skill: skill.name, category: group.category, rating }];
        }),
      )
      .sort((a, b) => a.rating - b.rating)
      .slice(0, 40);
  });
}

export function saveRoadmap(
  store: Store,
  availability: Availability,
  roadmap: Roadmap,
) {
  return store.write(async (db) => {
    const id = "ai-roadmap:" + randomUUID();
    await db.run(
      "INSERT INTO materials (id,kind,title,category_id,content,source,updated_at) VALUES (?,'tool-state','AI preparation roadmap','aws',?,'ai-roadmap',?)",
      id,
      JSON.stringify({ availability, roadmap }),
      timestamp(),
    );
    await activity(
      db,
      "ai-roadmap",
      id,
      "Generated an assessment-based roadmap",
    );
    return id;
  });
}

export function latestRoadmap(store: Store) {
  return store.read(async (db) => {
    const row = await db.get(
      "SELECT id,content FROM materials WHERE source='ai-roadmap' AND kind='tool-state' ORDER BY updated_at DESC,id DESC LIMIT 1",
    );
    return row
      ? {
          id: String(row.id),
          ...(JSON.parse(String(row.content)) as {
            availability: Availability;
            roadmap: Roadmap;
          }),
        }
      : null;
  });
}

export function videoCandidates(store: Store) {
  return store.read(async (db) => {
    const rows = await db.all(
      "SELECT id,title,content FROM materials WHERE kind='video' ORDER BY updated_at DESC LIMIT 60",
    );
    return rows.flatMap((row) => {
      try {
        const video = JSON.parse(String(row.content));
        const url = new URL(video.url);
        if (
          url.protocol !== "https:" ||
          ![
            "youtube.com",
            "www.youtube.com",
            "m.youtube.com",
            "youtu.be",
          ].includes(url.hostname)
        )
          return [];
        return [
          {
            id: String(row.id),
            title: String(row.title).slice(0, 200),
            channel: String(video.channel ?? "").slice(0, 100),
            tags: Array.isArray(video.tags)
              ? video.tags
                  .filter((tag: unknown) => typeof tag === "string")
                  .slice(0, 8)
                  .map((tag: string) => tag.slice(0, 60))
              : [],
          },
        ];
      } catch {
        return [];
      }
    });
  });
}
