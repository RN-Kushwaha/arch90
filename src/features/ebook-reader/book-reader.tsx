"use client";

import { PdfIntake } from "./pdf-intake";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import { Bookmark, BookOpen, Play, Upload, Pencil, Save, GripVertical, ArrowUp, ArrowDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { stageUpload } from "@/features/file-uploads/client";
import { materialMetadata } from "@/features/library/material-metadata";
import type { Snapshot } from "@/features/study-workspace/types";

import { categories } from "@/features/study-workspace/categories";
import type { Action } from "@/features/study-workspace/study-controls";

function tagsFor(content: Record<string, unknown>) {
  return Array.isArray(content.tags) ? content.tags.filter((tag): tag is string => typeof tag === "string") : [];
}

function LabelFields({ category, tags }: { category: string; tags: string[] }) {
  return <>
    <label>Category<select name="category" defaultValue={category} required>
      <option value="" disabled>Choose category</option>
      {categories.map(c => <option key={c.id} value={c.id}>{c.short}</option>)}
    </select></label>
    <label>Tags<Input name="tags" defaultValue={tags.join(", ")} placeholder="e.g. caching, queues" /></label>
  </>;
}

function parseTags(fields: FormData) {
  return [...new Set(String(fields.get("tags") ?? "").split(",").map(t => t.trim().toLowerCase()).filter(Boolean))];
}

function readerPath(id: string) {
  const key = id.replace(/^public-pdf-([a-f0-9]{64})$/, "$1");
  return "/pdf-reader/" + encodeURIComponent(key);
}

function subscribeToPosition(update: () => void) {
  window.addEventListener("storage", update);
  return () => window.removeEventListener("storage", update);
}

function ReadingLinks({ id, metadata }: { id: string; metadata: Record<string, unknown> }) {
  const remembered = useSyncExternalStore(subscribeToPosition, () => {
    try { return localStorage.getItem("arch90:reading-page:" + id); } catch { return null; }
  }, () => null);
  const resume = Number(remembered ?? metadata.lastPage);
  const canResume = Number.isSafeInteger(resume) && resume > 0 && (remembered !== null || resume > 1);
  const marks = Array.isArray(metadata.bookmarks) ? metadata.bookmarks.filter(
    (mark): mark is { page: number; label: string } =>
      Number.isSafeInteger(mark?.page) && mark.page > 0 && typeof mark.label === "string",
  ) : [];
  const href = readerPath(id);
  return <div className="pdf-reading-links">
    <Button asChild variant="outline" size="sm"><a href={canResume ? href + "#page=" + resume : href} target="_blank" rel="noopener noreferrer">
      {canResume ? <Play aria-hidden="true" /> : <BookOpen aria-hidden="true" />}
      {canResume ? "Resume on page " + resume : "Open reader"}
    </a></Button>
    {marks.length > 0 && <details>
      <summary><Bookmark size={14} aria-hidden="true" /> Bookmarks ({marks.length})</summary>
      <ul>{marks.map((mark, index) => <li key={index}>
        <a href={href + "#page=" + mark.page} target="_blank" rel="noopener noreferrer">
          {mark.label} <span>· p. {mark.page}</span>
        </a>
      </li>)}</ul>
    </details>}
  </div>;
}

export function Books({ data, refresh, act }: { data: Snapshot; refresh: () => Promise<void>; act: Action }) {
  const shelf = data.materials.find(item => item.id === "tool-state-bookshelf");
  const order: string[] = shelf ? JSON.parse(shelf.content) : [];
  const ranks = new Map(order.map((id,index) => [id,index]));
  const books = data.materials.filter(item => item.kind === "book").sort((a,b) =>
    (ranks.get(a.id) ?? Infinity) - (ranks.get(b.id) ?? Infinity));
  const [file,setFile] = useState<File|null>(null);
  const [target,setTarget] = useState("");
  function choose(candidate:File|null) {
    if(candidate && (!candidate.size || candidate.size>7*1024*1024 || !(/\.pdf$/i.test(candidate.name) || candidate.type==="application/pdf"))) {
      setError("Choose a PDF up to 7 MB.");return;
    }
    setError("");setUploaded("");setFile(candidate);
  }
  function move(id:string,to:string) {
    setTarget("");
    if(!to || id===to) return;
    const ids = books.map(book=>book.id);
    const index=ids.indexOf(to);
    if(index<0 || !ids.includes(id)) return;
    ids.splice(ids.indexOf(id),1);
    ids.splice(index,0,id);
    void act({action:"tool-state",key:"bookshelf",version:shelf?.version ?? -1,content:JSON.stringify(ids)},"Bookshelf order saved.");
  }
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploaded, setUploaded] = useState("");

  const [category, setCategory] = useState("");
  const [tag, setTag] = useState("");
  const tags = [...new Set(books.flatMap(book => tagsFor(materialMetadata(book))))].sort();
  const visible = books.filter(book => (!category || book.category_id === category) && (!tag || tagsFor(materialMetadata(book)).includes(tag)));

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);

    setUploading(true);
    setError("");
    setUploaded("");
    try {
      if (!(file instanceof File) || !file.size || file.size > 7 * 1024 * 1024) throw new Error("Choose a PDF up to 7 MB.");
      const uploadId = await stageUpload(file);
      const response = await fetch("/api/pdf", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uploadId, title: fields.get("title") || file.name, category_id: fields.get("category"), tags: parseTags(fields) }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      form.reset();
      setFile(null);
      await refresh();
      setUploaded(result.savedLocally ? "PDF added to your library and saved in public/pdf." : "PDF added to your library.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  return <div className="stack">
    <div className="pdf-filters"><h2><BookOpen size={20} aria-hidden="true" /> Bookshelf <small>{visible.length}</small></h2>
      <select aria-label="Filter PDFs by category" value={category} onChange={e => setCategory(e.target.value)}>
        <option value="">All categories</option>{categories.map(c => <option key={c.id} value={c.id}>{c.short}</option>)}
      </select>
      <select aria-label="Filter PDFs by tag" value={tag} onChange={e => setTag(e.target.value)}>
        <option value="">All tags</option>{tags.map(t => <option key={t}>{t}</option>)}
      </select>
    </div>
    <details className="upload-panel"><summary><Upload size={17} aria-hidden="true" /> Upload a PDF</summary>
      <CardContent><form className="toolbar pdf-upload" onSubmit={upload}>
        <PdfIntake file={file} choose={choose} disabled={uploading} />
        <Input aria-label="Book title" name="title" placeholder="Book title (optional)" maxLength={200} />
        <LabelFields category="" tags={[]} />
        <Button icon={Upload} disabled={!file} loading={uploading}>Upload PDF</Button>
      </form>{uploaded && <p role="status">{uploaded}</p>}{error && <p role="alert">{error}</p>}</CardContent>
    </details>
    {!visible.length && <p>No PDFs match these filters.</p>}
    <div className="pdf-library">{visible.map((book,index) => {
      const metadata = materialMetadata(book);
      const labels = tagsFor(metadata);
      return <article key={book.id} data-book-id={book.id} className={target===book.id?"shelf-target":""}>
        <div className="shelf-order">
          <span className="drag-grip" title="Drag to reorder" aria-hidden="true"
            onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);setTarget(book.id);}}
            onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))setTarget(document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>("[data-book-id]")?.dataset.bookId ?? "");}}
            onPointerCancel={()=>setTarget("")}
            onPointerUp={e=>move(book.id,document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>("[data-book-id]")?.dataset.bookId ?? "")}><GripVertical size={18}/></span>
          <small>Reading order · {books.indexOf(book)+1}</small>
          <button type="button" aria-label={"Move "+book.title+" earlier"} disabled={!index} onClick={()=>move(book.id,visible[index-1].id)}><ArrowUp size={16}/></button>
          <button type="button" aria-label={"Move "+book.title+" later"} disabled={index===visible.length-1} onClick={()=>move(book.id,visible[index+1].id)}><ArrowDown size={16}/></button>
        </div>
        <a className="pdf-open" href={readerPath(book.id)} target="_blank" rel="noopener noreferrer">
          <BookOpen aria-hidden="true" /><span><strong>{book.title}</strong>
          <small>{[categories.find(c => c.id === book.category_id)?.short, ...labels].filter(Boolean).join(" · ")}</small></span>
        </a>
        <ReadingLinks id={book.id} metadata={metadata} />
        <details><summary><Pencil size={15} aria-hidden="true"/> Edit book</summary><form className="stack" onSubmit={async e => {
          e.preventDefault();
          const form = e.currentTarget;
          const fields = new FormData(form);
          if (await act({ action: "book-labels", title: fields.get("title"), id: book.id, version: book.version, category_id: fields.get("category"), tags: parseTags(fields) }, "Book updated.")) form.closest("details")?.removeAttribute("open");
        }}><label>Title<Input name="title" defaultValue={book.title} maxLength={200} required /></label><LabelFields category={book.category_id} tags={labels} /><Button icon={Save}>Save changes</Button></form></details>
      </article>;
    })}</div>

  </div>;
}
