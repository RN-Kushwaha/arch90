"use client";

import { RefreshCw, Send, X, ArrowRight, MessagesSquare, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import type { Message } from "@/features/ai/contracts";
import { aiRequest } from "./assistant-client";
import { DraftReview } from "./draft-review";

type Summary = { id: string; title: string; version: number };
type Chat = Summary & { messages: Message[] };
const starterPrompts = [
  "Interview me on designing a rate limiter for a multi-tenant API.",
  "Give me a React performance scenario and challenge my assumptions.",
  "Help me practice explaining a difficult engineering leadership decision.",
];
const errorText = (err: unknown) =>
  err instanceof Error ? err.message : "The AI request failed.";

export function AiTools({ inDrawer = false }: { inDrawer?: boolean }) {
  const [chats, setChats] = useState<Summary[]>([]);
  const [chat, setChat] = useState<Chat>();
  const [mode, setMode] = useState<"chat" | "tutor">("chat");
  const [prompt, setPrompt] = useState("");
  const [operation, setOperation] = useState<"load" | "create" | "send" | null>("load");
  const busy = operation !== null;
  const [error, setError] = useState("");
  const pendingRequest = useRef<{
    id: string;
    chatId: string;
    prompt: string;
    mode: string;
  }>(null);
  const lastMessage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const { chats } = await aiRequest<{ chats: Summary[] }>(
          "",
          undefined,
          controller.signal,
        );
        setChats(chats);
        if (chats[0])
          setChat(
            await aiRequest<Chat>(
              "?chat=" + encodeURIComponent(chats[0].id),
              undefined,
              controller.signal,
            ),
          );
      } catch (err) {
        if (!controller.signal.aborted) setError(errorText(err));
      } finally {
        if (!controller.signal.aborted) setOperation(null);
      }
    })();
    return () => controller.abort();
  }, []);

  async function select(id: string) {
    if (!id || busy) return;
    setOperation("load");
    setError("");
    try {
      setChat(await aiRequest<Chat>("?chat=" + encodeURIComponent(id)));
      pendingRequest.current = null;
    } catch (err) {
      setError(errorText(err));
    } finally {
      setOperation(null);
    }
  }

  async function create() {
    const created = await aiRequest<Chat>("", {
      action: "new-chat",
      requestId: crypto.randomUUID(),
    });
    setChats((previous) => [
      { id: created.id, title: created.title, version: created.version },
      ...previous,
    ]);
    setChat(created);
    return created;
  }

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !prompt.trim()) return;
    setOperation("send");
    setError("");
    try {
      const current = chat ?? (await create());
      const text = prompt.trim();
      const old = pendingRequest.current;
      const id =
        old?.chatId === current.id && old.prompt === text && old.mode === mode
          ? old.id
          : crypto.randomUUID();
      pendingRequest.current = { id, prompt: text, chatId: current.id, mode };
      const updated = await aiRequest<Chat>("", {
        action: "chat",
        id: current.id,
        version: current.version,
        prompt: text,
        mode,
        requestId: id,
      });
      setChat(updated);
      setChats((previous) => [
        { id: updated.id, title: updated.title, version: updated.version },
        ...previous.filter((item) => item.id !== updated.id),
      ]);
      setPrompt("");
      pendingRequest.current = null;
      requestAnimationFrame(() =>
        lastMessage.current?.scrollIntoView({ block: "nearest" }),
      );
    } catch (err) {
      setError(errorText(err));
    } finally {
      setOperation(null);
    }
  }

  const controls = (
    <div className="stack">
        <div className="ai-chat-controls">
          <label>
            Conversation
            <select
              value={chat?.id ?? ""}
              disabled={busy}
              onChange={(e) => void select(e.target.value)}
            >
              <option value="" disabled>
                Choose a conversation
              </option>
              {chats.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.title}
                </option>
              ))}
            </select>
          </label>
          <Button icon={Plus} loading={operation === "create"}
            variant="outline"
            disabled={busy}
            onClick={async () => {
              setOperation("create");
              setError("");
              try {
                await create();
                setPrompt("");
                pendingRequest.current = null;
              } catch (err) {
                setError(errorText(err));
              } finally {
                setOperation(null);
              }
            }}
          >
            New chat
          </Button>
        </div>
        {chat && (
          <Button icon={RefreshCw} loading={operation === "load"}
            className="ai-reload"
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => void select(chat.id)}
          >
            Reload conversation
          </Button>
        )}
        {!chat?.messages.length && (
          <div className="ai-starters">
            {starterPrompts.map((text) => (
              <button
                type="button"
                key={text}
                onClick={() => setPrompt(text)}
                disabled={busy}
              >
                {text}
                <ArrowRight size={16} />
              </button>
            ))}
          </div>
        )}
        <div className="ai-messages" aria-label="Conversation">
          {chat?.messages.map((message, index) => (
            <div
              className={"ai-message " + message.role}
              key={message.requestId ?? index}
            >
              <b>{message.role === "user" ? "You" : "Architect coach"}</b>
              <p>{message.content}</p>
              {message.drafts?.map((draft, i) => (
                <DraftReview
                  key={i}
                  draftKey={`chat:${chat.id}:${message.requestId ?? index}:${i}`}
                  draft={draft}
                />
              ))}
              {message.role === "assistant" && !message.drafts?.length && (
                <DraftReview
                  draftKey={`chat:${chat.id}:${message.requestId ?? index}:manual`}
                  draft={{
                    type: "flashcard",
                    category: "aws",
                    title: (
                      chat.messages[index - 1]?.content ||
                      "What is the main idea to remember?"
                    ).slice(0, 180),
                    content: message.content.slice(0, 1800),
                  }}
                />
              )}
            </div>
          ))}
          <div ref={lastMessage} />
        </div>
        <form className="stack" onSubmit={send}>
          <label>
            Practice mode
            <select
              value={mode}
              disabled={busy}
              onChange={(e) => setMode(e.target.value as typeof mode)}
            >
              <option value="chat">Architecture interview</option>
              <option value="tutor">Focused study drill</option>
            </select>
          </label>
          <label>
            Your question or answer
            <Textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={4}
              required
              maxLength={12000}
              placeholder="Describe your approach and the constraint that worries you most."
            />
          </label>
          <div className="toolbar">
            <Button icon={Send} loading={operation === "send"} disabled={busy || !prompt.trim()} type="submit">
              {operation === "send" ? "Asking coach…" : "Ask coach"}
            </Button>
            <small className="muted">
              Your prompt and recent turns are sent to Gemini.
            </small>
          </div>
        </form>
        {error && (
          <p role="alert" className="danger">
            {error}
          </p>
        )}
    </div>
  );

  if (inDrawer) return controls;
  return (
    <Card className="ai-workbench">
      <CardHeader>
        <div className="ai-title">
          <MessagesSquare size={22} />
          <CardTitle>Architecture coaching</CardTitle>
        </div>
        <p className="muted">
          Practice a decision, defend the trade-offs, then save what you want to
          revisit.
        </p>
      </CardHeader>
      <CardContent>{controls}</CardContent>
    </Card>
  );
}

export function QuickAssist({ close }: { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="ai-drawer"
      aria-labelledby="quick-assist-title"
      onClose={close}
    >
      <header className="drawer-heading">
          <h2 id="quick-assist-title">Quick Assist</h2>
          <Button icon={X} size="icon" variant="ghost" aria-label="Close Quick Assist" onClick={() => dialog.current?.close()} />
      </header>
      <div className="drawer-body">
        <AiTools inDrawer />
      </div>
    </dialog>
  );
}
