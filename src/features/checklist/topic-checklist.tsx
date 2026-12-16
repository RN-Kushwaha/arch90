"use client";
import { TargetDatePicker } from "./target-date-picker";
import { usePendingAction, type Action, CategorySelect, CategoryBadge, Empty } from "@/features/study-workspace/study-controls";
import { endOfStudyDay, studyDate } from "@/features/checklist/study-date";
import { useState } from "react";

import { useSearchParams } from "next/navigation";
import { Check, ClipboardCheck, Save, Search, Target } from "lucide-react";
import { Button } from "@/components/ui/button";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { categories } from "@/features/study-workspace/categories";
import { type Snapshot } from "@/features/study-workspace/types";
import { type Topic } from "@/features/checklist/types";


export function Checklist({ data, act }: { data: Snapshot; act: Action }) {
  const params = useSearchParams();
  const [category, setCategory] = useState(params.get("category") || "");
  const [status, setStatus] = useState("open");
  const [query, setQuery] = useState("");
  const topics = data.topics.filter(
    (t) =>
      (!category || t.category_id === category) &&
      (status === "all" || Boolean(t.completed) === (status === "done")) &&
      t.title.toLowerCase().includes(query.toLowerCase()),
  );
  const complete = data.topics.filter((t) => t.completed).length;
  return (
    <>
      <section className="intro-banner">
        <div className="intro-icon">
          <ClipboardCheck />
        </div>
        <div>
          <h2>Study checklist</h2>
          <p>
            Start with high-priority scenarios. Explain a design aloud, compare
            alternatives, and write down what you missed.
          </p>
        </div>
        <div className="intro-count">
          <strong>
            {complete}
            <span> / {data.topics.length}</span>
          </strong>
          <small>topics completed</small>
        </div>
      </section>
      <div className="category-grid">
        {categories.map((c) => {
          const all = data.topics.filter((t) => t.category_id === c.id);
          const done = all.filter((t) => t.completed).length;
          return (
            <button
              className={
                "category-summary " + (category === c.id ? "selected" : "")
              }
              key={c.id} aria-pressed={category === c.id}
              onClick={() => setCategory(category === c.id ? "" : c.id)}
            >
              <CategoryBadge id={c.id} />
              <h3>{c.name.replace(c.short + " ", "")}</h3>
              <Progress value={all.length ? (done / all.length) * 100 : 0} />
              <span>
                {done} of {all.length} complete
              </span>
            </button>
          );
        })}
      </div>
      <div className="toolbar">
        <div className="search-field">
          <Search size={18} />
          <Input
            aria-label="Search topics"
            placeholder="Find a topic…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <CategorySelect value={category} onChange={setCategory} />
        <select
          aria-label="Completion filter"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="open">To prepare</option>
          <option value="done">Completed</option>
          <option value="all">All topics</option>
        </select>
        <span className="muted">{topics.length} topics</span>
      </div>
      <div className="topic-list">
        {topics.map((t) => (
          <TopicRow
            key={t.id + ":" + t.version + data.settings.timezone}
            topic={t}
            act={act}
            timezone={data.settings.timezone}
          />
        ))}
        {!topics.length && (
          <Empty>
            No topics match. Try another category or completion filter.
          </Empty>
        )}
      </div>
    </>
  );
}

function TopicRow({
  topic: t,
  act,
  timezone,
}: {
  topic: Topic;
  act: Action;
  timezone: string;
}) {
  const saving = usePendingAction("topic")?.id === t.id;
  const [notes, setNotes] = useState(t.notes);
  const [priority, setPriority] = useState(t.priority);
  const originalDue = t.due_at ? studyDate(t.due_at, timezone) : "";
  const [due, setDue] = useState(originalDue);
  const [dateError, setDateError] = useState("");
  const save = (completed = Boolean(t.completed)) => {
    let dueAt: string | null = null;
    try {
      dueAt =
        due === originalDue
          ? t.due_at
          : due
            ? endOfStudyDay(due, timezone)
            : null;
    } catch (error) {
      setDateError(
        error instanceof Error ? error.message : "Invalid due date.",
      );
      return;
    }
    setDateError("");
    return act(
      {
        action: "topic",
        id: t.id,
        version: t.version,
        completed,
        priority,
        notes,
        due_at: dueAt,
      },
      "Topic saved.",
    );
  };
  return (
    <article className="topic-row">
      <button
        disabled={saving} aria-busy={saving}
        className={"check-button " + (t.completed ? "checked" : "")}
        aria-label={
          (t.completed ? "Mark incomplete: " : "Complete: ") + t.title
        }
        onClick={() => void save(!t.completed)}
      >
        {Boolean(t.completed) && <Check size={15} />}
      </button>
      {dateError && (
        <p className="danger" role="alert">
          {dateError}
        </p>
      )}
      <details>
        <summary>
          <div className="topic-title">
            <h3>{t.title}</h3>
            <div>
              <CategoryBadge id={t.category_id} />
              <span className={"priority p" + t.priority}>
                {
                  ["", "High priority", "Medium priority", "Low priority"][
                    t.priority
                  ]
                }
              </span>
              {t.due_at && (
                <span className="muted">
                  Due {studyDate(t.due_at, timezone)}
                </span>
              )}
            </div>
          </div>
          <span className="expand-label">Notes & plan</span>
        </summary>
        <div className="topic-editor">
          <label>
            Study notes
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={5}
            />
          </label>
          <div className="toolbar">
            <label>
              Priority
              <select
                value={priority}
                onChange={(e) => setPriority(Number(e.target.value))}
              >
                <option value="1">High</option>
                <option value="2">Medium</option>
                <option value="3">Low</option>
              </select>
            </label>
            <TargetDatePicker value={due} change={setDue} timezone={timezone} />
            <Button icon={Save} loading={saving} onClick={() => void save()}>Save topic</Button>
          </div>
          <small className="muted">Source: {t.source}</small>
        </div>
      </details>
    </article>
  );
}
