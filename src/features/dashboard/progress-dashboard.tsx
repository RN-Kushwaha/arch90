"use client";

import Link from "next/link";
import {
  ArrowRight, AudioLines, BrainCircuit, ChartColumnIncreasing, ClipboardCheck,
  Clock, Layers3, ListChecks, Network, Target, Timer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { categories } from "@/features/study-workspace/categories";
import type { Snapshot } from "@/features/study-workspace/types";
import { CategoryBadge, categoryIcons, Metric } from "@/features/study-workspace/study-controls";

function StudyPlan({ plan, hasTopics }: { plan: Snapshot["plan"]; hasTopics: boolean }) {
  const minutes = plan.reduce((total, item) => total + item.minutes, 0);

  return (
    <Card className="dashboard-panel study-plan">
      <CardHeader className="dashboard-panel-header">
        <span className="panel-icon"><ListChecks size={18} aria-hidden="true" /></span>
        <h2>Today’s study plan</h2>
        {minutes > 0 && <span className="plan-duration"><Clock size={14} aria-hidden="true" /> {minutes} min</span>}
      </CardHeader>
      <CardContent>
        {plan.length > 0 ? (
          <ol className="plan-list">
            {plan.map((item, index) => (
              <li key={index}>
                <Link className="plan-item" href={item.href}>
                  <span className="plan-index" aria-hidden="true">{index + 1}</span>
                  <div>
                    <CategoryBadge id={item.category_id} />
                    <h3>{item.title}</h3>
                    <p>{item.reason}</p>
                  </div>
                  <span className="plan-time">{item.minutes} min <ArrowRight size={15} aria-hidden="true" /></span>
                </Link>
              </li>
            ))}
          </ol>
        ) : (
          <div className="plan-empty">
            <div className="plan-empty-copy">
              <h3>{hasTopics ? "You’re caught up" : "Your first session starts here"}</h3>
              <p>{hasTopics
                ? "Keep going with a scenario from the knowledge bank."
                : "Work through a scenario and practice explaining your trade-offs."}</p>
              <Button asChild size="sm">
                <Link href="/knowledge">Browse scenarios <ArrowRight aria-hidden="true" /></Link>
              </Button>
            </div>
            <div className="plan-art" aria-hidden="true">
              <span className="plan-art-branch plan-art-branch-top" />
              <span className="plan-art-branch plan-art-branch-bottom" />
              <span className="plan-art-node plan-art-main"><Network size={33} /></span>
              <span className="plan-art-node plan-art-top"><Layers3 size={19} /></span>
              <span className="plan-art-node plan-art-bottom"><ClipboardCheck size={20} /></span>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function Dashboard({ data }: { data: Snapshot }) {
  const done = data.topics.filter((topic) => topic.completed).length;
  const completed = data.mocks.filter((mock) => mock.submitted_at);
  const latest = completed[0];
  const completion = data.topics.length ? Math.round((done / data.topics.length) * 100) : 0;

  return (
    <div className="study-dashboard">
      <section className="focus-overview">
        <div><h2>Today’s focus</h2><strong>{data.plan[0]?.title ?? (done ? "Review your progress" : "Choose your first study track")}</strong>
          <Link href={data.plan[0]?.href ?? (done ? "/history" : "/assessment")}> {data.plan.length ? "Start session" : done ? "Open learning history" : "Start here"} <ArrowRight size={16} aria-hidden="true"/></Link>
        </div>
        <figure className="focus-budget"><div className="focus-dial" style={{"--fill":Math.min(100,100*data.plan.reduce((n,t)=>n+t.minutes,0)/Math.max(1,data.settings.daily_minutes))+"%"} as React.CSSProperties}>
          <span><b>{data.plan.reduce((n,t)=>n+t.minutes,0)}</b>min</span></div>
          <figcaption>Planned today<small>Daily target · {data.settings.daily_minutes} min</small></figcaption></figure>
      </section>
      <section className="metrics" aria-label="Study metrics">
        <Metric
          label="Checklist" icon={ClipboardCheck} tone="violet" href="/checklist"
          value={completion + "%"}
          detail={data.topics.length ? `${done} of ${data.topics.length} topics completed` : "No topics available yet"}
        />
        <Metric
          label="Due for recall" icon={BrainCircuit} tone="teal" href="/flashcards"
          value={data.dueCount}
          detail={data.dueCount ? "Flashcards ready to review" : "No flashcards due"}
        />
        <Metric
          label="Mock interviews" icon={AudioLines} tone="blue" href="/mocks"
          value={data.completedMocks ?? completed.length}
          detail={latest ? `Latest self-score · ${latest.score}%` : "No completed mock interviews"}
        />
        <Metric
          label="Daily focus" icon={Timer} tone="amber" href="/settings"
          value={data.settings.daily_minutes + " min"}
          detail="Your daily study target"
        />
      </section>
      <div className="dashboard-columns">
        <div className="dashboard-stack">
          <StudyPlan plan={data.plan} hasTopics={data.topics.length > 0} />
          <Card className="dashboard-panel">
            <CardHeader className="dashboard-panel-header">
              <span className="panel-icon"><ChartColumnIncreasing size={18} aria-hidden="true" /></span>
              <h2>Mock score trend</h2>
            </CardHeader>
            <CardContent>
              {completed.length ? (
                <div className="trend" aria-label="Recent mock scores">
                  {[...completed].reverse().slice(-12).map((mock, index, recent) => (
                    <div key={mock.id}>
                      <span>{mock.score}%</span>
                      <div className="trend-track" aria-hidden="true"><div style={{ height: `${mock.score}%` }} /></div>
                      <small>Mock {(data.completedMocks ?? completed.length) - recent.length + index + 1}</small>
                      <small>{new Date(mock.started_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</small>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="trend-empty">
                  <p>Complete a mock interview to see your scores here.</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
        <div className="dashboard-stack">
          <Card className="dashboard-panel">
            <CardHeader className="dashboard-panel-header">
              <span className="panel-icon"><Layers3 size={18} aria-hidden="true" /></span>
              <h2>Category progress</h2>
            </CardHeader>
            <CardContent className="category-progress-list">
              {categories.map((category) => {
                const topics = data.topics.filter((topic) => topic.category_id === category.id);
                const count = topics.filter((topic) => topic.completed).length;
                const Icon = categoryIcons[category.id];
                return (
                  <Link href={`/checklist?category=${category.id}`} className="category-progress-row" key={category.id}>
                    <span className={`category-progress-icon category-${category.id}`}><Icon size={16} aria-hidden="true" /></span>
                    <span className="category-progress-detail">
                      <span className="category-progress-name">
                        {category.short}
                        <span>{count}<span className="progress-total"> / {topics.length}</span></span>
                      </span>
                      <Progress
                        value={topics.length ? count / topics.length * 100 : 0}
                        aria-label={`${category.short} checklist progress`}
                        className="category-progress-bar"
                        indicatorClassName="bg-current"
                        style={{ color: category.color }}
                      />
                    </span>
                  </Link>
                );
              })}
            </CardContent>
          </Card>
          <Card className="dashboard-panel">
            <CardHeader className="dashboard-panel-header">
              <span className="panel-icon panel-icon-amber"><Target size={18} aria-hidden="true" /></span>
              <h2>Concepts to revisit</h2>
            </CardHeader>
            <CardContent>
              {data.weakTags.length ? (
                <>
                  <p className="dashboard-panel-note">Misses / attempts in submitted mocks</p>
                  <div className="heatmap">
                    {data.weakTags.map((item) => (
                      <Link
                        key={item.tag}
                        href={"/knowledge?tag=" + encodeURIComponent(item.tag)}
                        style={{ background: `rgba(217,119,6,${0.08 + (item.misses / item.attempts) * 0.2})` }}
                      >
                        {item.tag} <b>{item.misses}/{item.attempts}</b>
                      </Link>
                    ))}
                  </div>
                </>
              ) : (
                <p className="dashboard-panel-note">Feedback from your mock interviews will highlight topics to review.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
