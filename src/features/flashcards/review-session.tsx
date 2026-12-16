"use client";
import { usePendingAction, type Action, CategorySelect, CategoryBadge, Answer } from "@/features/study-workspace/study-controls";
import { X, BrainCircuit, BookOpen, ChevronDown, Check, Eye } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

import { Textarea } from "@/components/ui/textarea";

import { type Snapshot } from "@/features/study-workspace/types";
import { type Flashcard } from "@/features/flashcards/types";


export function Recall({ data, act }: { data: Snapshot; act: Action }) {
  const [category, setCategory] = useState("");
  const [draft, setDraft] = useState<{ cardId: string; explanation: string }>();
  const draftCard = draft && data.cards.find((card) => card.card_id === draft.cardId);
  const due = data.cards.filter(
    (c) =>
      c.next_review_at <= data.now && (!category || c.category_id === category),
  );
  const queueSize = data.cards.filter(c => !category || c.category_id === category).length;
  const card = due.find((card) => card.card_id === draft?.cardId) ?? due[0];
  const draftIsNoLongerDue = draft && (!draftCard || draftCard.next_review_at > data.now);
  return (
    <>
      <div className="toolbar">
        <CategorySelect value={category} onChange={setCategory} />
        <span className="muted">
          {due.length} due · {queueSize} cards in this queue
          {queueSize > 0 && <progress aria-label="Cards scheduled for later" max={queueSize} value={queueSize-due.length} />}
        </span>
      </div>
      {draftIsNoLongerDue && (
        <details className="notice" open>
          <summary>This card has left the due queue. Your unsaved explanation is below.</summary>
          <p className="response-text">{draft.explanation}</p>
          <Button icon={X} variant="outline" onClick={() => setDraft(undefined)}>Dismiss draft</Button>
        </details>
      )}
      {card ? (
        <RecallCard
          key={card.card_id + ":" + card.version}
          card={card}
          act={act}
          explanation={draft?.cardId === card.card_id ? draft.explanation : ""}
          onExplanationChange={(explanation) =>
            setDraft(explanation ? { cardId: card.card_id, explanation } : undefined)
          }
          onSaved={() =>
            setDraft((current) => current?.cardId === card.card_id ? undefined : current)
          }
        />
      ) : (
        <section className="recall-empty">
          <BrainCircuit size={24} aria-hidden="true" />
          <div>
            <h2>{data.cards.length ? "No cards due in this queue" : "Your flashcard queue is empty"}</h2>
            <p>{data.cards.length ? "Reviewed cards return on their next scheduled date." : "Choose a subject in Start here to create practice cards."}</p>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href="/assessment"><BookOpen aria-hidden="true" /> Start here</Link>
          </Button>
        </section>
      )}
      <details className="recall-help">
        <summary><BrainCircuit size={16} aria-hidden="true" /> How this session works <ChevronDown size={15} aria-hidden="true" /></summary>
        <div>
          <div className="method-grid">
            <div>
              <b>1. Retrieve</b>
              <p>
                Answer without looking. Explain it to an engineer new to the
                topic.
              </p>
            </div>
            <div>
              <b>2. Compare</b>
              <p>
                Check the reasoning, alternatives, and failure modes. Find the
                gap in your explanation.
              </p>
            </div>
            <div>
              <b>3. Space</b>
              <p>
                Rate actual recall. SM-2 schedules the next review using your
                difficulty and repetition history.
              </p>
            </div>
          </div>
          <p className="muted">
            SM-2 begins with 1- and 6-day successful intervals, then grows by
            ease factor. Again resets repetitions. Mock misses bring the concept
            back immediately.
          </p>
        </div>
      </details>
    </>
  );
}

function RecallCard({ card: c, act, explanation, onExplanationChange, onSaved }: {
  card: Flashcard;
  act: Action;
  explanation: string;
  onExplanationChange: (explanation: string) => void;
  onSaved: () => void;
}) {
  const pending = usePendingAction("review");
  const [revealed, setRevealed] = useState(false);
  const request = useRef(crypto.randomUUID());
  return (
    <Card className="recall-card">
      <CardHeader>
        <div className="section-heading">
          <CategoryBadge id={c.category_id} />
          <span className="muted">
            Review {c.repetitions + 1} · Ease {c.ease_factor.toFixed(2)}
          </span>
        </div>
        <h2>{c.question}</h2>
      </CardHeader>
      <CardContent>
        <label>
          Your explanation
          <Textarea
            rows={3}
            value={explanation}
            onChange={(e) => onExplanationChange(e.target.value)}
            placeholder="Explain it from memory. Include an example or a tradeoff."
          />
        </label>
        {!revealed ? (
          <Button
            className="section-space"
            disabled={!explanation.trim()}
            onClick={() => setRevealed(true)}
          >
            <Eye aria-hidden="true" /> Reveal &amp; compare
          </Button>
        ) : (
          <>
            <div className="reveal">
              <Answer question={c} />
            </div>
            <h3>How well did you recall it?</h3>
            <div className="rating-buttons">
              {(["again", "hard", "good", "easy"] as const).map((rating, i) => (
                <Button icon={BrainCircuit} loading={pending?.id === c.card_id && pending.rating === rating}
                  key={rating}
                  variant={rating === "good" ? "default" : "outline"}
                  onClick={() =>
                    void act(
                      {
                        action: "review",
                        id: c.card_id,
                        version: c.version,
                        request_id: request.current,
                        rating,
                        explanation,
                      },
                      "Recall saved. Your next review is scheduled.",
                    ).then((saved) => {
                      if (saved) onSaved();
                    })
                  }
                >
                  <span>
                    {["Again", "Hard", "Good", "Easy"][i]}
                    <small>
                      {
                        [
                          "Could not recall",
                          "Recalled with difficulty",
                          "Correct with effort",
                          "Clear and confident",
                        ][i]
                      }
                    </small>
                  </span>
                </Button>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
