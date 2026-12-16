"use client";
import { usePendingAction, type Action, localTime, CategorySelect, CategoryBadge, Empty } from "@/features/study-workspace/study-controls";
import { History, Pencil, Plus, Save, Search, X } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { RichEditor } from "@/features/documents/rich-editor";

import { type CategoryId } from "@/features/study-workspace/categories";
import { type Snapshot } from "@/features/study-workspace/types";
import { type Material } from "@/features/library/types";


export function Library({ data, act, initialKind = "", notesOnly = false }: { data: Snapshot; act: Action; initialKind?: string; notesOnly?: boolean }) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState(initialKind);
  const [category, setCategory] = useState("");
  const [editing, setEditing] = useState<Material | null | undefined>();
  const materials = data.materials.filter(
    (m) =>
      m.kind !== "tool-state" && (!kind || m.kind === kind) &&
      (!category || m.category_id === category) &&
      (m.title + " " + m.content).toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <>
      <div className="toolbar">
        <div className="search-field">
          <Search size={18} aria-hidden="true" />
          <Input
            aria-label={notesOnly ? "Search notes" : "Search materials"}
            placeholder={notesOnly ? "Search notes…" : "Search saved materials…"}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <CategorySelect value={category} onChange={setCategory} />
        {!notesOnly && <select
          aria-label="Material type"
          value={kind}
          onChange={(e) => setKind(e.target.value)}
        >
          <option value="">All materials</option>
          {[...new Set([initialKind, ...data.materials.map((m) => m.kind)].filter(Boolean))].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>}
        {["", "note", "document"].includes(kind) && <Button onClick={() => setEditing(null)}><Plus aria-hidden="true" /> New {kind === "document" && !notesOnly ? "document" : "note"}</Button>}
      </div>
      {editing !== undefined && (
        <MaterialForm
          key={editing?.id || "new"}
          material={editing}
          act={act}
          defaultKind={notesOnly || kind === "document" ? "document" : "note"}
          close={() => setEditing(undefined)}
        />
      )}
      <div className="questions">
        {materials.map((m) => (
          <details key={m.id} className="question-card">
            <summary>
              <div>
                <div className="inline-tags">
                  <CategoryBadge id={m.category_id} />
                  {!notesOnly && <Badge variant="outline">{m.kind}</Badge>}
                </div>
                <h3>{m.title}</h3>
                <small className="muted">Updated <time dateTime={m.updated_at}>{localTime(m.updated_at)}</time></small>
              </div>
            </summary>
            <div className="question-answer">
              <MaterialContent material={m}/>
              <div className="toolbar">
                {["note","document"].includes(m.kind) && <Button variant="outline" onClick={() => setEditing(m)}>
                  <Pencil aria-hidden="true" /> Edit
                </Button>}
                <VersionHistory id={m.id} />
              </div>
            </div>
          </details>
        ))}
      </div>
      {!materials.length && editing === undefined && <Empty>{notesOnly
        ? query || category ? "No notes match your filters." : "Create your first note."
        : "No materials match your filters."}</Empty>}
    </>
  );
}

function MaterialForm({
  material: m,
  act,
  close,
  defaultKind,
}: {
  material: Material | null;
  defaultKind: "note" | "document";
  act: Action;
  close: () => void;
}) {
  const [category, setCategory] = useState(m?.category_id || "react");
  const materialKind = m?.kind ?? defaultKind;
  const saving = !!usePendingAction("material");
  const [content,setContent]=useState(m?.content||"");
  return (
    <Card className="section-space">
      <CardHeader>
        <CardTitle>{m ? "Edit note" : "New note"}</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            if (
              await act(
                {
                  action: "material",
                  id: m?.id,
                  version: m?.version,
                  title: f.get("title"),
                  category_id: category,
                  content,
                  kind: materialKind,
                },
                "Note saved with version history.",
              )
            )
              close();
          }}
        >
          <label>
            Title
            <Input
              name="title"
              defaultValue={m?.title}
              required
              maxLength={200}
            />
          </label>
          <CategorySelect
            value={category}
            onChange={(v) => setCategory(v as CategoryId)}
            all={false}
          />
          <label>
            Your notes
            {materialKind === "document" ? <RichEditor content={content} onChange={setContent}/> : <Textarea rows={9} value={content} onChange={e=>setContent(e.target.value)}/>}
          </label>
          <div className="toolbar">
            <Button icon={Save} loading={saving} type="submit">Save note</Button>
            <Button icon={X} type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function VersionHistory({ id }: { id: string }) {
  const [versions, setVersions] =
    useState<
      { id: number; title: string; content: string; created_at: string }[]
    >();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  return (
    <div>
      <Button icon={History} loading={loading}
        variant="ghost"
        onClick={() => {
          setLoading(true);
          setError("");
          void fetch("/api/study?view=versions&id=" + encodeURIComponent(id))
            .then(async (r) => {
              const data = await r.json();
              if (!r.ok) throw new Error(data.error);
              setVersions(data);
            })
            .catch((e) => setError(e.message))
            .finally(() => setLoading(false));
        }}
      >
        Previous versions
      </Button>
      {error && <p role="alert">{error}</p>}
      {versions && (
        <div className="stack">
          {!versions.length && <p className="muted">No earlier edits.</p>}
          {versions.map((v) => (
            <details key={v.id}>
              <summary>
                {localTime(v.created_at)} · {v.title}
              </summary>
              <pre className="material-content">{v.content}</pre>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}

function MaterialContent({material}:{material:Material}) {
 let item: Record<string,unknown> | null = null; try {item=JSON.parse(material.content)} catch {}
 const raw=String(item?.url||item?.fileUrl||item?.videoUrl||"");
 const safe=raw.startsWith("/")&&!raw.startsWith("//") || /^https?:\/\//i.test(raw);
 return <>{material.kind === "document" ? <RichEditor content={material.content} onChange={()=>{}} readOnly/> : <pre className="material-content">{material.content}</pre>}{safe&&<a className="resource-link" href={raw} target="_blank" rel="noreferrer">Open {material.kind === "book" ? "sample PDF" : "resource"}</a>}</>;
}
