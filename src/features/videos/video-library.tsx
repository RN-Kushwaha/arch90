"use client";

import { useState } from "react";
import { ExternalLink, Play, Plus, Save, Search, X } from "lucide-react";
import { VideoRecommendations } from "./video-recommendations";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { Snapshot } from "@/features/study-workspace/types";
import type { Material } from "@/features/library/types";
import type { Action } from "@/features/study-workspace/study-controls";
import { materialMetadata } from "@/features/library/material-metadata";

type VideoResult = { id: string; title: string; channel: string };

function youtube(url: string) {
  try {
    const u = new URL(url);
    if (u.hostname === "youtu.be") return u.pathname.slice(1);
    if (["www.youtube.com", "youtube.com", "m.youtube.com"].includes(u.hostname)) {
      return u.pathname.startsWith("/embed/") ? u.pathname.split("/")[2] : u.searchParams.get("v");
    }
  } catch {}
  return null;
}

export function Videos({ data, act }: { data: Snapshot; act: Action }) {
  const videos = data.materials.filter((item) => item.kind === "video");
  const [selected, setSelected] = useState<Material | null>(null);
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [results, setResults] = useState<VideoResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState("");
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [externalOnly, setExternalOnly] = useState(false);
  const playerId = selected && youtube(String(materialMetadata(selected).url || ""));
  const matching = videos.filter((video) =>
    [video.title, materialMetadata(video).channel].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const showResults = submitted && submitted === query.trim();

  async function search(event: React.FormEvent) {
    event.preventDefault();
    const text = query.trim();
    if (!text || searching) return;
    setSearching(true);
    setSubmitted(text);
    setResults([]);
    setError("");
    setExternalOnly(false);
    try {
      const response = await fetch("/api/discover?" + new URLSearchParams({ q: text }));
      const body = await response.json();
      if (body.code === "youtube-not-configured") setExternalOnly(true);
      else if (!response.ok) throw new Error(body.error || "Video search failed.");
      else setResults(body.results);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Video search failed.");
    } finally {
      setSearching(false);
    }
  }

  async function save(key: string, title: string, url: string, channel?: string) {
    setSaving(key);
    try {
      return await act({ action: "media-create", kind: "video", title, content: JSON.stringify({ url, channel }) }, "Video added.");
    } finally {
      setSaving("");
    }
  }

  return (
    <div className="stack">
      {selected && (
        <Card>
          <CardHeader className="split"><CardTitle>{selected.title}</CardTitle>
            <Button icon={X} variant="outline" onClick={() => setSelected(null)}>Close player</Button>
          </CardHeader>
          <CardContent>{playerId
            ? <iframe className="media-frame" title={selected.title} src={"https://www.youtube-nocookie.com/embed/" + encodeURIComponent(playerId)} allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen />
            : <p>Unsupported video URL.</p>}</CardContent>
        </Card>
      )}
      <section className="video-discovery" aria-label="Discover videos">
          <form className="toolbar video-search" onSubmit={search}>
            <Input aria-label="Search videos" list="saved-video-titles" maxLength={200} required value={query}
              onChange={(event) => setQuery(event.target.value)} placeholder="Search for architecture talks" />
            <datalist id="saved-video-titles">{matching.slice(0, 8).map((v) => <option key={v.id} value={v.title} />)}</datalist>
            <Button icon={Search} type="submit" loading={searching} disabled={!query.trim()}>{searching ? "Searching…" : "Search"}</Button>
          </form>
          {showResults && !searching && <>
            {error && <p role="alert">{error}</p>}
            {(externalOnly || error) ? <Button variant="outline" asChild>
              <a href={"https://www.youtube.com/results?" + new URLSearchParams({ search_query: submitted })} target="_blank" rel="noreferrer">
                <ExternalLink aria-hidden="true" /> Search on YouTube
              </a>
            </Button> : !results.length && <p role="status">No YouTube results for “{submitted}”.</p>}
            {results.map((video) => <div className="history-row" key={video.id}>
              <b>{video.title}</b><p>{video.channel}</p>
              <Button icon={Plus} variant="outline" loading={saving === video.id} disabled={!!saving}
                onClick={() => void save(video.id, video.title, "https://www.youtube.com/watch?v=" + video.id, video.channel)}>Add to library</Button>
            </div>)}
          </>}
          {query.trim() && <p role="status">{matching.length} matching saved {matching.length === 1 ? "video" : "videos"}</p>}
      </section>
      <VideoRecommendations select={(id) => {
        const video = videos.find((entry) => entry.id === id);
        if (video) { setSelected(video); window.scrollTo({ top: 0 }); }
      }} />
      <div><Button icon={adding ? X : Plus} onClick={() => setAdding(!adding)}>{adding ? "Cancel" : "Add video"}</Button></div>
      {adding && <Card><CardContent><form className="stack" onSubmit={async (event) => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        const url = String(fields.get("url"));
        if (!youtube(url)) { setFormError("Use a valid YouTube video URL."); return; }
        setFormError("");
        if (await save("new-video", String(fields.get("title")), url)) setAdding(false);
      }}>
        <label>Title<Input name="title" required /></label>
        <label>YouTube URL<Input name="url" type="url" required /></label>
        {formError && <p role="alert">{formError}</p>}
        <Button icon={Save} loading={saving === "new-video"} type="submit">Save video</Button>
      </form></CardContent></Card>}
      <div className="media-grid">{matching.map((video) => <Card key={video.id}>
        <CardHeader>{(() => {
          const id = youtube(String(materialMetadata(video).url ?? ""));
          return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? <img className="talk-thumbnail" src={"https://i.ytimg.com/vi/"+id+"/mqdefault.jpg"} alt="" loading="lazy" referrerPolicy="no-referrer" /> : null;
        })()}<CardTitle>{video.title}</CardTitle><p>{String(materialMetadata(video).channel || "Video")}</p></CardHeader>
        <CardContent><Button icon={Play} onClick={() => { setSelected(video); window.scrollTo({ top: 0 }); }}>Play video</Button>
          <Button variant="outline" aria-pressed={materialMetadata(video).watched === true}
            onClick={() => void act({ action: "video-progress", id: video.id, version: video.version, watched: !materialMetadata(video).watched }, "Watch progress saved.")}>
            {materialMetadata(video).watched ? "Watched" : "Mark watched"}
          </Button></CardContent>
      </Card>)}</div>
    </div>
  );
}
