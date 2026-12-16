"use client";
import { useEffect, useState } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

import { localTime } from "@/features/study-workspace/study-controls";

function learningEvent(kind: string, detail: string, resource: string | null) {
  let parsed;
  try { parsed = JSON.parse(detail); } catch { parsed = null; }
  const value = parsed?.progress ?? parsed;
  const device = typeof parsed?.device === "string" ? parsed.device : "";
  let title = "";
  if (kind === "reading" && Number.isInteger(value?.page)) title = (resource || "Reading position") + " · page " + value.page;
  if (kind === "mock-submit") title = "Completed a mock interview" + (typeof value?.score === "number" ? " · "+value.score+"%" : "");
  if (kind === "video-progress" && value?.watched) title = "Finished watching " + (value.title || "a video");
  if (kind === "topic" && value?.changes?.completed && !value.previous?.completed) title = "Completed " + (resource || value.previous?.title || "a checklist topic");
  return title ? {title, device} : null;
}

export function History() {
  const [data, setData] = useState<{
    reviews: {
      id: string;
      question: string;
      rating: string;
      explanation: string;
      created_at: string;
    }[];
    activity: {
      id: string;
      kind: string;
      detail: string;
      title: string | null;
      created_at: string;
    }[];
  }>();
  const [error, setError] = useState("");
  useEffect(() => {
    void fetch("/api/study?view=learning-history")
      .then(async (r) => {
        const value = await r.json();
        if (!r.ok) throw new Error(value.error);
        setData(value);
      })
      .catch((e) => setError(e.message));
  }, []);
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p>Loading history…</p>;
  const events = data.activity.flatMap(a => {
    const event = learningEvent(a.kind,a.detail,a.title);
    return event ? [{...event,id:a.id,date:a.created_at}] : [];
  });
  const counts = new Map<string, number>();
  for (const date of [...events.map(event => event.date), ...data.reviews.map(review => review.created_at)]) {
    const key = new Date(date).toDateString();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const week = Array.from({length:7}, (_, i) => {
    const day = new Date();
    day.setDate(day.getDate() - 6 + i);
    return { day, count:counts.get(day.toDateString()) ?? 0 };
  });
  const peak = Math.max(1,...week.map(d => d.count));
  return (
    <div className="learning-history">
      <section className="week-panel" aria-label="Study activity over the last seven days">
        <div><h2>This week</h2><strong>{week.filter(d => d.count).length} of 7</strong><p>days with study activity</p></div>
        <ol className="week-chart">{week.map(({day,count})=><li key={day.toDateString()} aria-label={day.toDateString()+": "+count+" study activities"}>
          <small>{count}</small><div className="week-track"><i style={{height:(count/peak*100)+"%"}} /></div>
          <span>{day.toLocaleDateString(undefined,{weekday:"narrow"})}</span>
        </li>)}</ol>
      </section>
      <Card>
        <CardHeader>
          <CardTitle>Recall journal</CardTitle>
        </CardHeader>
        <CardContent>
          {data.reviews.length ? (
            data.reviews.map((r) => (
              <details className="history-row" key={r.id}>
                <summary>
                  <Badge variant="outline">{r.rating}</Badge> {r.question}
                  <small>{localTime(r.created_at)}</small>
                </summary>
                <p className="response-text">{r.explanation}</p>
              </details>
            ))
          ) : (
            <p className="muted">Your saved explanations appear here after a review. <a className="underline" href="/flashcards">Review flashcards</a></p>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Study activity</CardTitle>
        </CardHeader>
        <CardContent>
          {events.map(event => <div key={event.id} className="milestone">
            <strong>{event.title}</strong><small>{localTime(event.date)}{event.device && " · "+event.device}</small>
          </div>)}
          {!events.length && <p className="muted">Finish a topic, save a reading position or submit a mock to see it here.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
