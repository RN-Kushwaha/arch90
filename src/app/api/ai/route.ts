import { withStudyDevice } from "@/features/activity-history/record";
import { type NextRequest } from "next/server";
import { z } from "genkit";
import { requireApiAccess } from "@/lib/auth/access";
import { getStore } from "@/lib/db/store";
import { execute } from "@/features/study-workspace/mutations";
import { getSavedAiDraft } from "@/features/ai/drafts";
import { InputError } from "@/lib/http/input-error";
import { requireSameOrigin } from "@/features/file-uploads/chunks";
import { actionSchema } from "@/features/ai/contracts";
import {
  appendTurn,
  assessmentForAI,
  contextFor,
  getChat,
  latestRoadmap,
  listChats,
  newChat,
  saveRoadmap,
  videoCandidates,
} from "@/features/ai/study-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function json(value: unknown, status = 200) {
  return Response.json(value, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}
function failure(error: unknown) {
  if (error instanceof InputError)
    return json({ error: error.message }, error.status);
  if (error instanceof z.ZodError || error instanceof SyntaxError)
    return json({ error: "Check the input and try again." }, 400);
  if (error instanceof Error && error.message === "GEMINI_NOT_CONFIGURED")
    return json(
      { error: "Set GEMINI_API_KEY on the server to enable AI generation." },
      503,
    );
  // Provider errors can include prompts or credentials. Keep them out of responses and logs.
  return json(
    {
      error:
        "The AI operation could not finish. Check your Gemini configuration or try again.",
    },
    502,
  );
}

export async function GET(request: NextRequest) {
  const denied = await requireApiAccess();
  if (denied) return denied;
  try {
    const store = getStore();
    const params = request.nextUrl.searchParams;
    const draft = params.get("draft");
    if (draft && draft.length <= 250)
      return json({ saved: await getSavedAiDraft(store, draft) });
    const id = params.get("chat");
    if (id) return json(await getChat(store, id.slice(0, 200)));
    if (params.get("view") === "roadmap")
      return json({
        assessment: await assessmentForAI(store),
        saved: await latestRoadmap(store),
      });
    return json({ chats: await listChats(store) });
  } catch (error) {
    return failure(error);
  }
}

async function readSmallBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new InputError("Request body is missing.");
  const decoder = new TextDecoder();
  let text = "",
    size = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) return text + decoder.decode();
      size += part.value.byteLength;
      if (size > 64 * 1024) {
        await reader.cancel();
        throw new InputError("AI request is too large.", 413);
      }
      text += decoder.decode(part.value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

async function loadFlows() {
  if (!process.env.GEMINI_API_KEY && !process.env.GOOGLE_API_KEY)
    throw new InputError(
      "Set GEMINI_API_KEY on the server to enable AI generation.",
      503,
    );
  const { getFlows } = await import("@/features/ai/genkit");
  return getFlows();
}

export async function POST(request: NextRequest) {
  return withStudyDevice(request, () => handlePost(request));
}

async function handlePost(request: NextRequest) {
  const denied = await requireApiAccess();
  if (denied) return denied;
  try {
    requireSameOrigin(request);
    const input = actionSchema.parse(JSON.parse(await readSmallBody(request)));
    const store = getStore();
    switch (input.action) {
      case "new-chat":
        return json(await newChat(store, input.requestId));
      case "save-draft":
        return json(
          await execute(
            {
              action: "ai-save",
              request_id: input.requestId,
              draft_key: input.draftKey,
              kind: input.draft.type,
              category_id: input.draft.category,
              title: input.draft.title,
              content: input.draft.content,
            },
            store,
          ),
        );
      case "chat": {
        const chat = await getChat(store, input.id);
        if (chat.messages.some((msg) => msg.requestId === input.requestId))
          return json(chat);
        if (chat.messages.length >= 200)
          throw new InputError(
            "This conversation has reached 100 turns. Start a new chat to continue.",
            409,
          );
        if (chat.version !== input.version)
          throw new InputError(
            "Conversation changed in another window. Reload it before sending again.",
            409,
          );
        const result = await (
          await loadFlows()
        ).coach({
          prompt: input.prompt,
          mode: input.mode,
          history: contextFor(chat.messages),
        });
        return json(
          await appendTurn(store, {
            ...input,
            reply: {
              role: "assistant",
              content: result.answer,
              drafts: result.drafts,
            },
          }),
        );
      }
      case "roadmap": {
        if (
          !input.availability.weekdayMinutes &&
          !input.availability.weekendMinutes
        )
          throw new InputError("Set some weekday or weekend study time.");
        const assessment = await assessmentForAI(store);
        if (!assessment.length)
          throw new InputError(
            "Save at least one skill rating in Self Assessment first.",
          );
        const roadmap = await (
          await loadFlows()
        ).roadmap({
          availability: input.availability,
          assessment,
        });
        const id = await saveRoadmap(store, input.availability, roadmap);
        return json({ id, availability: input.availability, roadmap });
      }
      case "videos": {
        const assessment = await assessmentForAI(store);
        if (!assessment.length)
          throw new InputError(
            "Save at least one skill rating in Self Assessment first.",
          );
        const videos = await videoCandidates(store);
        if (!videos.length)
          throw new InputError("Add videos to your library first.");
        const result = await (await loadFlows()).videos({ assessment, videos });
        const byId = new Map(videos.map((video) => [video.id, video]));
        const seen = new Set<string>();
        const recommendations = result.recommendations.flatMap(
          (recommendation) => {
            const video = byId.get(recommendation.id);
            if (!video || seen.has(video.id)) return [];
            seen.add(video.id);
            return [{ ...recommendation, title: video.title }];
          },
        );
        if (!recommendations.length)
          throw new InputError(
            "No suitable recommendations were returned. Try again.",
            502,
          );
        return json({ recommendations });
      }
    }
  } catch (error) {
    return failure(error);
  }
}
