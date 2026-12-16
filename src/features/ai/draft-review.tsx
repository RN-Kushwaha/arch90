"use client";

import { Save } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { categories } from "@/features/study-workspace/categories";
import type { Draft } from "@/features/ai/contracts";
import { aiRequest } from "./assistant-client";

export function DraftReview({
  draft,
  draftKey,
}: {
  draft: Draft;
  draftKey: string;
}) {
  const [value, setValue] = useState(draft);
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState("");
  const requestId = useRef<string>(null);
  const [open, setOpen] = useState(false);
  const [savedKind, setSavedKind] = useState<Draft["type"]>();
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    void aiRequest<{ saved: { kind: Draft["type"] } | null }>(
      "?draft=" + encodeURIComponent(draftKey),
      undefined,
      controller.signal,
    )
      .then(({ saved }) => {
        if (!controller.signal.aborted && saved) {
          setSavedKind(saved.kind);
          setStatus("saved");
        }
      })
      .catch(() => {
        /* The write remains idempotent if the status read fails. */
      });
    return () => controller.abort();
  }, [draftKey, open]);
  const flashcard = value.type === "flashcard";
  return (
    <details
      className="ai-draft"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        {flashcard ? "Flashcard" : "Checklist item"} · {draft.title}
      </summary>
      <form
        className="stack"
        onSubmit={async (event) => {
          event.preventDefault();
          if (status !== "idle") return;
          setStatus("saving");
          setError("");
          try {
            requestId.current ??= crypto.randomUUID();
            const result = await aiRequest<{ kind: Draft["type"] }>("", {
              action: "save-draft",
              requestId: requestId.current,
              draftKey,
              draft: value,
            });
            setSavedKind(result.kind);
            setStatus("saved");
          } catch (error) {
            setError(
              error instanceof Error
                ? error.message
                : "Unable to save this draft.",
            );
            setStatus("idle");
          }
        }}
      >
        <fieldset className="stack" disabled={status !== "idle"}>
          <label>
            Save to
            <select
              value={value.type}
              onChange={(e) =>
                setValue({ ...value, type: e.target.value as Draft["type"] })
              }
            >
              <option value="flashcard">Flashcards</option>
              <option value="checklist">Checklist</option>
            </select>
          </label>
          <label>
            Category
            <select
              value={value.category}
              onChange={(e) =>
                setValue({
                  ...value,
                  category: e.target.value as Draft["category"],
                })
              }
            >
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            {flashcard ? "Recall question" : "Task"}
            <Input
              value={value.title}
              required
              minLength={10}
              maxLength={180}
              onChange={(e) => setValue({ ...value, title: e.target.value })}
            />
          </label>
          <label>
            {flashcard ? "Answer" : "How to verify it"}
            <Textarea
              value={value.content}
              required
              minLength={10}
              maxLength={1800}
              onChange={(e) => setValue({ ...value, content: e.target.value })}
            />
          </label>
          <Button icon={Save} loading={status === "saving"} type="submit">
            {status === "saving" ? "Saving…" : "Save to study queue"}
          </Button>
        </fieldset>
        {status === "saved" && (
          <p role="status">
            Saved.{" "}
            <Link
              href={savedKind === "flashcard" ? "/flashcards" : "/checklist"}
            >
              Open {savedKind === "flashcard" ? "flashcards" : "checklist"}
            </Link>
          </p>
        )}
        {error && (
          <p role="alert" className="danger">
            {error}
          </p>
        )}
      </form>
    </details>
  );
}
