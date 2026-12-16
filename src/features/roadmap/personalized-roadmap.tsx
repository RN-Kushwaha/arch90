"use client";

import { Sparkles, CalendarDays, Target } from "lucide-react";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import { CategoryBadge } from "@/features/study-workspace/study-controls";
import type { Availability, Roadmap } from "@/features/ai/contracts";
import { DraftReview } from "@/features/ai/draft-review";
import { aiRequest } from "@/features/ai/assistant-client";

type Plan = { id: string; roadmap: Roadmap; availability: Availability };
type RoadmapContext = {
  assessment: { skill: string; rating: number }[];
  saved: Plan | null;
};
const controls = [
  {
    key: "weekdayMinutes",
    title: "Time per weekday",
    max: 180,
    min: 0,
    step: 15,
    unit: "min",
  },
  {
    key: "weekendMinutes",
    title: "Time per weekend day",
    max: 360,
    min: 0,
    step: 15,
    unit: "min",
  },
  {
    key: "weeks",
    title: "Roadmap length",
    max: 12,
    min: 2,
    step: 1,
    unit: "weeks",
  },
] as const;
const weeklyBudget = (time: Availability) =>
  time.weekdayMinutes * 5 + time.weekendMinutes * 2;

export function AiRoadmap() {
  const [availability, setAvailability] = useState<Availability>({
    weekdayMinutes: 30,
    weekendMinutes: 60,
    weeks: 4,
  });
  const [context, setContext] = useState<RoadmapContext>();
  const [plan, setPlan] = useState<Plan | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void aiRequest<RoadmapContext>(
      "?view=roadmap",
      undefined,
      controller.signal,
    )
      .then((value) => {
        setContext(value);
        setPlan(value.saved);
        if (value.saved) setAvailability(value.saved.availability);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message);
      });
    return () => controller.abort();
  }, []);
  return (
    <div className="stack">
      <Card className="ai-workbench">
        <CardHeader>
          <div className="ai-title">
            <CalendarDays size={22} />
            <CardTitle>Plan your interview runway</CardTitle>
          </div>
          <p className="muted">
            Start with your least confident skills and fit practice into the
            time you actually have.
          </p>
        </CardHeader>
        <CardContent className="stack">
          {context?.assessment.length ? (
            <div className="ai-focus-list">
              {context.assessment.slice(0, 5).map((item, index) => (
                <span key={index}>
                  {item.skill} · {item.rating}/5
                </span>
              ))}
            </div>
          ) : (
            <p>
              {context ? (
                <>
                  Save a few ratings in{" "}
                  <Link href="/assessment">Self Assessment</Link> to generate
                  your plan.
                </>
              ) : (
                "Loading assessment…"
              )}
            </p>
          )}
          <form
            className="stack"
            onSubmit={async (event) => {
              event.preventDefault();
              setPending(true);
              setError("");
              try {
                setPlan(
                  await aiRequest<Plan>("", {
                    action: "roadmap",
                    availability,
                  }),
                );
              } catch (err) {
                setError(
                  err instanceof Error
                    ? err.message
                    : "Could not generate your roadmap.",
                );
              } finally {
                setPending(false);
              }
            }}
          >
            <div className="ai-availability">
              {controls.map((control) => (
                <div key={control.key} className="stack">
                  <span className="split">
                    <b>{control.title}</b>
                    <output>
                      {availability[control.key]} {control.unit}
                    </output>
                  </span>
                  <Slider
                    aria-label={control.title}
                    min={control.min}
                    max={control.max}
                    step={control.step}
                    disabled={pending}
                    value={[availability[control.key]]}
                    onValueChange={([value]) =>
                      setAvailability((previous) => ({
                        ...previous,
                        [control.key]: value,
                      }))
                    }
                  />
                </div>
              ))}
            </div>
            <div className="toolbar">
              <Button icon={Sparkles} loading={pending}
                type="submit"
                disabled={
                  pending ||
                  !context?.assessment.length ||
                  !weeklyBudget(availability)
                }
              >
                {pending ? "Building roadmap…" : "Generate study roadmap"}
              </Button>
              <span className="muted">
                {weeklyBudget(availability)} min per week
              </span>
            </div>
          </form>
          {error && (
            <p role="alert" className="danger">
              {error}
            </p>
          )}
        </CardContent>
      </Card>
      {plan && (
        <section className="stack" aria-label="Saved roadmap">
          <Card>
            <CardHeader>
              <div className="ai-title">
                <Target size={22} />
                <CardTitle>
                  Your {plan.roadmap.weeks.length}-week preparation plan
                </CardTitle>
              </div>
              <p>{plan.roadmap.focus}</p>
              <span className="muted">
                {weeklyBudget(plan.availability)} min per week · Saved in SQLite
              </span>
            </CardHeader>
          </Card>
          <div className="ai-roadmap-grid">
            {plan.roadmap.weeks.map((week, index) => (
              <Card key={index}>
                <CardHeader>
                  <div className="split">
                    <small className="muted">Week {index + 1}</small>
                    <CategoryBadge id={week.category} />
                  </div>
                  <CardTitle>{week.title}</CardTitle>
                </CardHeader>
                <CardContent className="stack">
                  <p>
                    <b>Practice:</b> {week.drill}
                  </p>
                  <p>
                    <b>Deliverable:</b> {week.deliverable}
                  </p>
                  <p>
                    <b>Success check:</b> {week.successCheck}
                  </p>
                  <DraftReview
                    key={plan.id + ":" + index}
                    draftKey={`roadmap:${plan.id}:${index}`}
                    draft={{
                      type: "checklist",
                      category: week.category,
                      title: `Week ${index + 1}: ${week.title}`.slice(0, 180),
                      content: `${week.deliverable}\n\nSuccess check: ${week.successCheck}`,
                    }}
                  />
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
