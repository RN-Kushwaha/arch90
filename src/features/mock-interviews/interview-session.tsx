"use client";
import { usePendingAction, type Action, localTime, CategoryBadge, Answer } from "@/features/study-workspace/study-controls";
import { ChartColumn, CheckCheck, RefreshCw, Save, X, Clock, History, Play, Target } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

import { Textarea } from "@/components/ui/textarea";
import { StudyRequestError, requestStudy } from "@/features/study-workspace/api-client";

import { type Snapshot } from "@/features/study-workspace/types";
import { type Question } from "@/features/knowledge-bank/types";
import { type Mock, type MockItem, type MockSaveResult } from "@/features/mock-interviews/types";


export function Mocks({ data, act, refresh }: {
  data: Snapshot;
  act: Action;
  refresh: () => Promise<void>;
}) {
  const starting = !!usePendingAction("mock-start");
  const [count, setCount] = useState(8);
  const [minutes, setMinutes] = useState(30);
  const active = data.mocks.find((m) => !m.submitted_at);
  return (
    <>
      {active ? (
        <MockSession key={active.id} mock={active} refresh={refresh} />
      ) : (
        <Card className="mock-start">
          <CardHeader>
            <h2 className="workspace-section-title"><Target size={19} aria-hidden="true" /> Configure your mock</h2>
            <p>
              Practice across your categories, starting with questions that need revision.
            </p>
          </CardHeader>
          <CardContent>
            <form
              className="toolbar"
              onSubmit={(e) => {
                e.preventDefault();
                void act(
                  { action: "mock-start", count, minutes },
                  "Mock started. Answers autosave while the timer runs.",
                );
              }}
            >
              <label>
                Questions
                <select
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                >
                  {[4, 8, 12, 16, 24, 32].map((n) => (
                    <option key={n} value={n}>
                      {n} questions
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Time limit
                <select
                  value={minutes}
                  onChange={(e) => setMinutes(Number(e.target.value))}
                >
                  {[10, 20, 30, 45, 60, 90].map((n) => (
                    <option key={n} value={n}>
                      {n} minutes
                    </option>
                  ))}
                </select>
              </label>
              <Button type="submit" icon={Play} loading={starting}>Start timed mock</Button>
            </form>
            <p className="muted">
              Self-scored, 0–5 per question. Explain your assumptions, design,
              alternatives, failure handling, and validation.
            </p>
          </CardContent>
        </Card>
      )}
      <h2 className="section-space workspace-section-title"><History size={19} aria-hidden="true" /> Past attempts</h2>
      <MockHistory completed={data.completedMocks ?? 0} />
    </>
  );
}

type MockHistoryEntry = Omit<Mock, "items"> & { item_count: number };

function MockHistory({ completed }: { completed: number }) {
  const [entries, setEntries] = useState<MockHistoryEntry[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const load = useCallback(async (offset: number, signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/study?view=mocks&offset=${offset}`, {
        signal,
      });
      if (!response.ok) throw new Error("Could not load mock history.");
      const page = await response.json();
      setEntries((previous) =>
        offset ? [...previous, ...page.entries] : page.entries,
      );
      setNext(page.next);
    } catch {
      if (!signal?.aborted) setError("Could not load mock history.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    if (completed) void load(0, controller.signal);
    else setEntries([]);
    return () => controller.abort();
  }, [completed, load]);
  return (
    <>
      {entries.map((entry) => (
        <MockResult key={entry.id} entry={entry} />
      ))}
      {error && <p role="alert">{error}</p>}
      {next !== null && (
        <Button icon={History} loading={loading}
          variant="outline"
          onClick={() => void load(next)}
        >
          Load older attempts
        </Button>
      )}
      {loading && <p>Loading mock history…</p>}
      {!completed && (
        <p className="muted">
          No completed attempts yet. Your first result establishes a baseline.
        </p>
      )}
    </>
  );
}

function MockResult({ entry }: { entry: MockHistoryEntry }) {
  const [open, setOpen] = useState(false);
  const [mock, setMock] = useState<Mock>();
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!open || mock) return;
    const controller = new AbortController();
    setError(false);
    void fetch("/api/study?view=mock&id=" + encodeURIComponent(entry.id), {
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error("Could not load mock details.");
        return response.json();
      })
      .then(setMock)
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [entry.id, mock, open]);
  return (
    <details
      className="question-card"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        <div className="split">
          <h3>
            {localTime(entry.started_at)} · {entry.item_count} questions
          </h3>
          <Badge>{entry.score}% self-score</Badge>
        </div>
      </summary>
      {open && (
        <div className="question-answer stack">
          {error && (
            <p role="alert">
              Could not load details. Close and reopen to retry.
            </p>
          )}
          {!error && !mock && <p>Loading attempt…</p>}
          {mock && <MockAnswers mock={mock} />}
        </div>
      )}
    </details>
  );
}

function MockAnswers({ mock: m }: { mock: Mock }) {
  return (
    <>
      {m.items.map((item, i) => (
        <div className="mock-result" key={item.question_id}>
          <CategoryBadge id={item.category_id} />
          <h3>
            {i + 1}. {item.prompt}
          </h3>
          <p className="response-text">
            {item.response || "No response saved."}
          </p>
          <b>Self-score: {item.self_score}/5</b>
          <Answer
            question={{
              answer: item.answer || "",
              tradeoffs: item.tradeoffs || "",
              failure_modes: item.failure_modes || "",
              rubric: item.rubric || "",
            }}
          />
        </div>
      ))}
    </>
  );
}

type UnsavedAnswer = { question: number; response: string; score?: number | null };

function hasChanges(item: MockItem, previous: MockItem) {
  return item.response !== previous.response || item.self_score !== previous.self_score;
}

function MockSession({ mock, refresh }: { mock: Mock; refresh: () => Promise<void> }) {
  const [items, setItems] = useState(mock.items);
  const [remaining, setRemaining] = useState(
    Math.max(0, new Date(mock.expires_at).getTime() - Date.now()),
  );
  const [saveState, setSaveState] = useState("Saved");
  const [pending, setPending] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [paused, setPaused] = useState(false);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const [unsavedAnswers, setUnsavedAnswers] = useState<UnsavedAnswer[]>([]);
  const version = useRef(mock.version);
  const saved = useRef(mock.items);
  const latest = useRef(mock.items);
  const saving = useRef(false);
  const serverExpired = useRef(false);
  const dirty = useCallback(
    () => latest.current.some((item, index) => hasChanges(item, saved.current[index])),
    [],
  );

  const replaceItems = useCallback((next: MockItem[]) => {
    latest.current = next;
    setItems(next);
  }, []);

  const save = useCallback(
    async (submit = false) => {
      if (saving.current || conflict || submitted) return;
      saving.current = true;
      setSaveState("Saving…");
      setPending(true);
      setSubmitting(submit);
      const sent = latest.current;
      try {
        const result = await requestStudy<MockSaveResult>({
          action: "mock-save",
          id: mock.id,
          version: version.current,
          submit,
          items: sent.map(({ question_id, response, self_score }) => ({
            question_id, response, self_score,
          })),
        });
        version.current = result.version;
        if (result.expired) {
          serverExpired.current = true;
          setRemaining(0);
        }
        setPaused(false);
        if (result.submitted) {
          setSubmitted(true);
          setSaveState("Mock submitted.");
          await refresh().catch(() => setSaveState("Mock submitted. Reload to see your results."));
          return;
        }

        const persisted = new Map(result.items.map((item) => [item.question_id, item]));
        const missed: UnsavedAnswer[] = [];
        saved.current = sent.map((item) => ({ ...item, ...persisted.get(item.question_id) }));
        const next = latest.current.map((item, index) => {
          const serverItem = saved.current[index];
          const responseChanged = item.response !== sent[index].response;
          const responseMissed = result.expired && (
            item.response !== serverItem.response || sent[index].response !== serverItem.response
          );
          if (responseMissed) {
            missed.push({
              question: index + 1,
              response: item.response !== serverItem.response ? item.response : sent[index].response,
              score: item.self_score,
            });
          }
          return {
            ...serverItem,
            response: !result.expired && responseChanged ? item.response : serverItem.response,
            self_score: !responseMissed && item.self_score !== sent[index].self_score
              ? item.self_score : serverItem.self_score,
          };
        });
        replaceItems(next);
        if (missed.length) {
          setUnsavedAnswers((previous) => [...previous, ...missed]);
          setSaveState("Some changes missed the deadline. Review the saved answers before submitting.");
        } else {
          setSaveState(next.some((item, index) => hasChanges(item, saved.current[index]))
            ? "Unsaved changes" : "Saved to SQLite");
        }
      } catch (error) {
        setPaused(true);
        if (error instanceof StudyRequestError && error.status === 409) setConflict(true);
        setSaveState(error instanceof Error ? error.message : "Could not save the mock.");
      } finally {
        saving.current = false;
        setPending(false);
        setSubmitting(false);
      }
    },
    [conflict, mock.id, refresh, replaceItems, submitted],
  );

  async function recover() {
    if (saving.current) return;
    saving.current = true;
    setPending(true);
    try {
      const response = await fetch("/api/study?view=mock&id=" + encodeURIComponent(mock.id), {
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Could not load the saved draft. Try again.");
      const current: Mock = await response.json();
      const expired = serverExpired.current || Date.parse(current.expires_at) <= Date.now();
      const base = new Map(saved.current.map((item) => [item.question_id, item]));
      const local = new Map(latest.current.map((item) => [item.question_id, item]));
      const displaced: UnsavedAnswer[] = [];
      const next = current.items.map((serverItem, index) => {
        const draft = local.get(serverItem.question_id);
        const previous = base.get(serverItem.question_id);
        if (!draft || !previous) return serverItem;
        const changedResponse = draft.response !== previous.response;
        const changedScore = draft.self_score !== previous.self_score;
        const keepResponse = changedResponse && !expired && !current.submitted_at &&
          (serverItem.response === previous.response || serverItem.response === draft.response);
        const response = keepResponse ? draft.response : serverItem.response;
        const keepScore = changedScore && !current.submitted_at && response === draft.response &&
          (serverItem.self_score === previous.self_score || serverItem.self_score === draft.self_score);
        if ((changedResponse && draft.response !== response) ||
            (changedScore && !keepScore && draft.self_score !== serverItem.self_score)) {
          displaced.push({ question: index + 1, response: draft.response, score: draft.self_score });
        }
        return { ...serverItem, response, self_score: keepScore ? draft.self_score : serverItem.self_score };
      });
      version.current = current.version;
      saved.current = current.items;
      replaceItems(next);
      setUnsavedAnswers((previous) => [...previous, ...displaced]);
      setConflict(false);
      setPaused(false);
      setSubmitted(Boolean(current.submitted_at));
      if (expired) setRemaining(0);
      setSaveState(current.submitted_at ? "This mock was submitted on another device."
        : displaced.length ? "Latest draft loaded. Review the unsaved changes below."
        : "Latest draft loaded.");
    } catch (error) {
      setSaveState(error instanceof Error ? error.message : "Could not load the saved draft.");
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  useEffect(() => {
    const updateTimer = () => setRemaining(
      serverExpired.current ? 0 : Math.max(0, Date.parse(mock.expires_at) - Date.now()),
    );
    const timer = setInterval(updateTimer, 500);
    return () => clearInterval(timer);
  }, [mock.expires_at]);
  useEffect(() => {
    if (conflict || paused || submitted) return;
    const timer = setInterval(() => {
      if (dirty()) void save();
    }, 1500);
    return () => clearInterval(timer);
  }, [conflict, dirty, paused, save, submitted]);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty() || unsavedAnswers.length) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, unsavedAnswers.length]);

  function update(
    index: number,
    key: "response" | "self_score",
    value: string | number | null,
  ) {
    if (conflict || submitted) return;
    setPaused(false);
    setSaveState("Unsaved changes");
    replaceItems(latest.current.map((item, i) => (i === index ? { ...item, [key]: value } : item)));
  }
  return (
    <>
      <div className="session-bar">
        <div>
          <b>{items.filter(item=>item.response.trim()).length} of {items.length} answered</b>
          <progress aria-label="Questions answered" max={items.length} value={items.filter(item=>item.response.trim()).length} />
          <span role="status">
            {saveState} · deadline {localTime(mock.expires_at)}
          </span>
        </div>
        <strong className={remaining < 60000 ? "danger" : ""}>
          <Clock size={20} />
          {Math.floor(remaining / 60000)}:
          {String(Math.floor(remaining / 1000) % 60).padStart(2, "0")}
        </strong>
        {conflict ? (
          <Button icon={RefreshCw} loading={pending} variant="outline" disabled={pending} onClick={() => void recover()}>
            Load latest draft
          </Button>
        ) : submitted ? (
          <Button icon={ChartColumn} variant="outline" onClick={() => void refresh().catch(() => setSaveState("Could not load results. Retry."))}>
            View results
          </Button>
        ) : (
          <Button icon={Save} loading={pending && !submitting} variant="outline" disabled={pending} onClick={() => void save()}>
            Save draft
          </Button>
        )}
      </div>
      {unsavedAnswers.length > 0 && (
        <details open className="notice">
          <summary>Unsaved changes from this device</summary>
          {unsavedAnswers.map(({ question, response, score }, index) => (
            <div key={index}>
              <b>Question {question}{score == null ? "" : ` · Self-score ${score}/5`}</b>
              <p className="response-text">{response || "(Blank response)"}</p>
            </div>
          ))}
          <Button icon={X} variant="outline" onClick={() => setUnsavedAnswers([])}>
            Dismiss unsaved changes
          </Button>
        </details>
      )}
      {!remaining && !submitted && (
        <p className="notice">
          Time expired. Responses are locked to the last server autosave.
          Self-score the saved work before submitting.
        </p>
      )}
      <nav className="mock-question-nav" aria-label="Mock questions">
        <Button variant="outline" disabled={!questionIndex} onClick={() => setQuestionIndex(questionIndex - 1)}>Previous</Button>
        <span aria-live="polite">{questionIndex + 1} of {items.length}</span>
        <Button variant="outline" disabled={questionIndex >= items.length - 1} onClick={() => setQuestionIndex(questionIndex + 1)}>Next</Button>
      </nav>
      {items.map((item, i) => (
        <Card key={item.question_id} className={i === questionIndex ? "section-space" : "section-space mock-other-question"}>
          <CardHeader>
            <div className="inline-tags">
              <Badge variant="outline">
                Question {i + 1}/{items.length}
              </Badge>
              <CategoryBadge id={item.category_id} />
            </div>
            <h3>{item.prompt}</h3>
          </CardHeader>
          <CardContent>
            <label>
              Your response
              <Textarea
                aria-label={"Response " + (i + 1)}
                rows={5}
                value={item.response}
                disabled={!remaining || conflict || submitting || submitted}
                onChange={(e) => update(i, "response", e.target.value)}
                placeholder="Clarify requirements, propose a design, compare options, discuss failures, and describe validation."
              />
            </label>
            <div className="score-row">
              <label>
                Self-score
                <select
                  aria-label={"Score " + (i + 1)}
                  disabled={conflict || submitting || submitted}
                  value={item.self_score ?? ""}
                  onChange={(e) =>
                    update(
                      i,
                      "self_score",
                      e.target.value === "" ? null : Number(e.target.value),
                    )
                  }
                >
                  <option value="">Choose a score</option>
                  {[0, 1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n}/5
                    </option>
                  ))}
                </select>
              </label>
              <p className="muted">
                One point each: requirements, design, alternatives, failure
                handling, validation or concrete outcome. Blank responses score
                0.
              </p>
            </div>
          </CardContent>
        </Card>
      ))}
      <div className="toolbar section-space">
        <Button icon={CheckCheck} loading={submitting} disabled={pending || conflict || submitted} onClick={() => void save(true)}>
          Submit & review results
        </Button>
        <p className="muted">
          Scores of 0–2 bring the concept back to high-priority revision.
        </p>
      </div>
    </>
  );
}
