"use client";
import { usePendingAction, type Action, CategorySelect, CategoryBadge, Empty, Answer } from "@/features/study-workspace/study-controls";
import { useEffect, useRef, useState } from "react";

import { useSearchParams } from "next/navigation";
import { Plus, Save, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

import { type Snapshot } from "@/features/study-workspace/types";


export function Knowledge({ data, act }: { data: Snapshot; act: Action }) {
  const params = useSearchParams();
  return <KnowledgeResults key={params.toString()} data={data} act={act}
    initialQuery={params.get("q") || ""} initialTag={params.get("tag") || ""} selected={params.get("scenario")} />;
}

function KnowledgeResults({ data, act, initialQuery, initialTag, selected }: {
  data: Snapshot; act: Action; initialQuery: string; initialTag: string; selected: string | null;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState("");
  const [tag, setTag] = useState(initialTag);
  const [results, setResults] = useState(data.questions);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const selectedCard = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (selectedCard.current) {
      selectedCard.current.open = true;
      selectedCard.current.scrollIntoView({ block: "nearest" });
    }
  }, [selected, results]);
  const allTags = [...new Set(data.questions.flatMap((q) => q.tags))].sort();
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const search = new URLSearchParams({
        view: "search",
        q: query,
        tag,
        category,
      });
      void fetch("/api/study?" + search, { signal: controller.signal })
        .then(async (r) => {
          const v = await r.json();
          if (!r.ok) throw new Error(v.error);
          setResults(v);
          setError("");
        })
        .catch((e) => {
          if (e.name !== "AbortError") setError(e.message);
        });
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, tag, category, data.questions]);
  return (
    <>
      <div className="toolbar">
        <div className="search-field">
          <Search size={18} />
          <Input
            aria-label="Search knowledge"
            placeholder="Search scenarios, answers, failure modes…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <CategorySelect value={category} onChange={setCategory} />
        <select
          aria-label="Tag filter"
          value={tag}
          onChange={(e) => setTag(e.target.value)}
        >
          <option value="">All tags</option>
          {allTags.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <Button onClick={() => setAdding(!adding)}>
          {adding ? <X aria-hidden="true" /> : <Plus aria-hidden="true" />}
          {adding ? "Close form" : "Add scenario"}
        </Button>
      </div>
      {adding && <QuestionForm act={act} onDone={() => setAdding(false)} />}
      {error && <p role="alert">{error}</p>}
      <div className="section-heading">
        <p className="muted">
          {results.length} scenarios{results.some(q => !q.answer) && " · " + results.filter(q => !q.answer).length + " awaiting an answer"}
        </p>
      </div>
      <div className="questions">
        {results.map((q) => (
          <details className="question-card" key={q.id} ref={selected === q.id ? selectedCard : undefined}>
            <summary>
              <div>
                <div className="inline-tags">
                  <CategoryBadge id={q.category_id} />
                  {Boolean(q.revision_priority) && (
                    <span className="priority p1">Revision priority</span>
                  )}
                  {!q.answer && <Badge variant="outline">Prompt only</Badge>}
                </div>
                <h3>{q.question}</h3>
                <div className="tag-list">
                  {q.tags.map((t) => (
                    <span key={t}>#{t}</span>
                  ))}
                </div>
              </div>
            </summary>
            <div className="question-answer">
              {q.answer ? (
                <Answer question={q} />
              ) : (
                <p>
                  This original question was preserved without an answer.
                  Research it, then use Add scenario to write your own answer
                  and create a flashcard.
                </p>
              )}

            </div>
          </details>
        ))}
      </div>
      {!results.length && <Empty>{query || tag || category ? "No scenarios match these filters." : <>Create your first practice questions in <a className="underline" href="/assessment">Start here</a>.</>}</Empty>}
    </>
  );
}

function QuestionForm({ act, onDone }: { act: Action; onDone: () => void }) {
  const saving = !!usePendingAction("question");
  const [category, setCategory] = useState("react");
  return (
    <Card className="section-space">
      <CardHeader>
        <CardTitle>Add your own scenario</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="form-grid"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            if (
              await act(
                {
                  action: "question",
                  category_id: category,
                  question: f.get("question"),
                  answer: f.get("answer"),
                  tradeoffs: f.get("tradeoffs"),
                  failure_modes: f.get("failure_modes"),
                  tags: String(f.get("tags"))
                    .split(",")
                    .map((t) => t.trim())
                    .filter(Boolean),
                },
                "Scenario and flashcard saved.",
              )
            )
              onDone();
          }}
        >
          <label>
            Category
            <CategorySelect
              value={category}
              onChange={setCategory}
              all={false}
            />
          </label>
          <label>
            Tags, separated by commas
            <Input name="tags" placeholder="caching, resilience" />
          </label>
          <label className="full">
            Scenario
            <Input name="question" required minLength={10} maxLength={3000} />
          </label>
          <label className="full">
            Your answer
            <Textarea name="answer" required minLength={10} rows={5} />
          </label>
          <label>
            Trade-offs
            <Textarea name="tradeoffs" rows={3} />
          </label>
          <label>
            Failure modes
            <Textarea name="failure_modes" rows={3} />
          </label>
          <Button icon={Save} loading={saving} type="submit">Save scenario &amp; flashcard</Button>
        </form>
      </CardContent>
    </Card>
  );
}
