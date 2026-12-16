"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createContext, useContext } from "react";
import Link from "next/link";
import { ArrowUpRight, Atom, Cloud, Layers3, Server, Tag, UsersRound, type LucideIcon } from "lucide-react";

import { Card } from "@/components/ui/card";

import { categories, type CategoryId } from "@/features/study-workspace/categories";
import { type Question } from "@/features/knowledge-bank/types";

export const PendingStudyAction = createContext<Record<string, unknown> | null>(null);

export function usePendingAction(action: string) {
  const pending = useContext(PendingStudyAction);
  return pending?.action === action ? pending : null;
}

export type Action = (
  body: Record<string, unknown>,
  message?: string,
) => Promise<boolean>;

const catName = (id: string) =>
  categories.find((c) => c.id === id)?.short || id;

export function localTime(value: string) {
  return new Date(value).toLocaleString();
}

export function CategorySelect({
  value,
  onChange,
  all = true,
}: {
  value: string;
  onChange: (v: string) => void;
  all?: boolean;
}) {
  return (
    <Select value={value || "all"} onValueChange={v=>onChange(v === "all" ? "" : v)}>
      <SelectTrigger aria-label="Category" className="category-filter"><SelectValue /></SelectTrigger>
      <SelectContent>{all && <SelectItem value="all">All categories</SelectItem>}
        {categories.map(c=><SelectItem key={c.id} value={c.id}>{all ? c.short : c.name}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

export const categoryIcons = {
  programming: Layers3,
  react: Atom,
  node: Server,
  aws: Cloud,
  leadership: UsersRound,
} satisfies Record<CategoryId, LucideIcon>;

export function CategoryBadge({ id }: { id: string }) {
  const Icon = Object.hasOwn(categoryIcons, id) ? categoryIcons[id as CategoryId] : Tag;
  return (
    <span className={"category category-" + id}>
      <Icon size={12} aria-hidden="true" /> {catName(id)}
    </span>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="empty">
      <span className="panel-icon"><Layers3 size={20} aria-hidden="true" /></span>
      <p>{children}</p>
    </div>
  );
}

export function Metric({
  label, value, detail, href, tone, icon: Icon,
}: {
  label: string;
  value: string | number;
  detail: string;
  href: string;
  tone: "violet" | "teal" | "blue" | "amber";
  icon: LucideIcon;
}) {
  return (
    <Card className={`metric metric-${tone}`}>
      <Link href={href} className="metric-link">
        <span className="metric-heading">
          <span className="metric-icon"><Icon size={17} aria-hidden="true" /></span>
          <span>{label}</span>
          <ArrowUpRight className="metric-arrow" size={16} aria-hidden="true" />
        </span>
        <strong>{value}</strong>
        <p>{detail}</p>
      </Link>
    </Card>
  );
}

export function Answer({
  question: q,
}: {
  question: Pick<Question, "answer" | "tradeoffs" | "failure_modes" | "rubric">;
}) {
  return (
    <div className="answer-sections">
      <section>
        <h4>Reasoning & approach</h4>
        <p>{q.answer}</p>
      </section>
      {q.tradeoffs && (
        <section>
          <h4>Trade-offs to discuss</h4>
          <p>{q.tradeoffs}</p>
        </section>
      )}
      {q.failure_modes && (
        <section className="failure">
          <h4>What fails in production?</h4>
          <p>{q.failure_modes}</p>
        </section>
      )}
      {q.rubric && (
        <section>
          <h4>Self-assessment rubric</h4>
          <p>{q.rubric}</p>
        </section>
      )}
    </div>
  );
}
