"use client";

import { useState, type FormEvent } from "react";
import { SubjectManager } from "@/features/subjects/subject-manager";
import { RotateCcw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CategoryBadge, usePendingAction, type Action } from "@/features/study-workspace/study-controls";
import type { Snapshot } from "@/features/study-workspace/types";

export function Assessment({ data, act }: { data: Snapshot; act: Action }) {
  const [subject, setSubject] = useState(data.subjects?.find(s => !s.archived)?.name ?? "");
  const [skills, setSkills] = useState("");
  const [ready, setReady] = useState("");
  const activeSubjects = data.subjects?.filter(s => !s.archived) ?? [];
  const selected = activeSubjects.some(s=>s.name===subject) ? subject : activeSubjects[0]?.name ?? "";
  const creating = !!usePendingAction("learning-track");
  const saving = !!usePendingAction("tool-state");
  const groups = data.assessmentGroups ?? [];
  const [saved, setSaved] = useState(data.assessmentRatings ?? {});
  const [ratings, setRatings] = useState(saved);
  const [version, setVersion] = useState(
    data.materials.find((item) => item.id === "tool-state-assessment")?.version ?? -1,
  );
  const changed = [...new Set([...Object.keys(saved), ...Object.keys(ratings)])]
    .some((id) => (saved[id] ?? 0) !== (ratings[id] ?? 0));

  function rate(id: string, value: number) {
    setRatings((previous) => {
      const next = { ...previous };
      if (value) next[id] = value;
      else delete next[id];
      return next;
    });
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!changed || saving) return;
    const done = await act({
      action: "tool-state", key: "assessment", version, content: JSON.stringify(ratings),
    }, "Assessment saved.");
    if (done) {
      setSaved(ratings);
      setVersion(version + 1);
    }
  }

  return (
    <div className="stack">
      <form className="assessment-group track-setup" onSubmit={async event => {
        event.preventDefault();
        const name = selected.trim();
        if (!name || creating) return;
        if (await act({ action: "learning-track", subject: name,
          skills: skills.split(",").map(skill => skill.trim()).filter(Boolean) }, "Study resources ready.")) {
          setReady(name);
          setSkills("");
        }
      }}>
        <h2>Build a study track</h2>
        <p>Get a chapter, practice questions and flashcards for your subject. Custom skills use Gemini.</p>
        <label>Subject<select value={selected} required onChange={e => setSubject(e.target.value)}>
          {data.subjects?.filter(s => !s.archived).map(s => <option key={s.id}>{s.name}</option>)}
        </select></label>

        <label>Additional skills (optional)<input value={skills} onChange={e => setSkills(e.target.value)} placeholder="Comma-separated, e.g. async I/O, testing" /></label>
        <Button type="submit" loading={creating}>Create study resources</Button>
        {ready && <p role="status">{ready} is ready. <a className="underline" href="/my-roadmap">Roadmap</a> · <a className="underline" href="/knowledge">Knowledge bank</a> · <a className="underline" href="/flashcards">Flashcards</a></p>}
      </form>
    <SubjectManager data={data} act={act} />
    <form className="assessment-form" onSubmit={save}>
      <p className="muted">Self-rate each skill using a recent example: 1 · learning, 2 · can explain, 3 · can implement, 4 · can troubleshoot, 5 · can teach and defend trade-offs.</p>
      <div className="assessment-groups">
        {groups.map((group) => (
          <section key={group.id} className="assessment-group" aria-labelledby={"group-" + group.id}>
            <header>
              <CategoryBadge id={group.category} />
              <h2 id={"group-" + group.id}>{group.title}</h2>
              <small>{group.skills.filter(skill=>ratings[skill.id]).length} of {group.skills.length} assessed</small>
              <progress aria-label={group.title+" assessment coverage"} max={group.skills.length} value={group.skills.filter(skill=>ratings[skill.id]).length} />
            </header>
            {group.skills.map((skill) => (
              <label className="assessment-skill" key={skill.id}>
                {skill.name}
                <select value={ratings[skill.id] ?? 0} disabled={saving}
                  aria-label={"Confidence: " + skill.name}
                  onChange={(event) => rate(skill.id, Number(event.target.value))}>
                  <option value={0}>Not assessed</option>
                  {[1, 2, 3, 4, 5].map((score) => <option key={score} value={score}>{score} / 5</option>)}
                </select>
              </label>
            ))}
          </section>
        ))}
      </div>
      <div className="toolbar">
        <Button icon={Save} type="submit" disabled={!changed} loading={saving}>Save assessment</Button>
        <Button icon={RotateCcw} type="button" variant="outline"
          disabled={saving || !Object.values(ratings).some(Boolean)} onClick={() => setRatings({})}>
          Reset ratings
        </Button>
      </div>
    </form>
    </div>
  );
}
