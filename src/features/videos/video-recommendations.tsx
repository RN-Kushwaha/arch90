"use client";
import { Play, Sparkles } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { aiRequest } from "@/features/ai/assistant-client";

type Recommendation = { id: string; title: string; reason: string; exercise: string };

export function VideoRecommendations({ select }: { select: (id: string) => void }) {
  const [items, setItems] = useState<Recommendation[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  return <section className="video-recommendations" aria-label="Video recommendations">
      <div><Button icon={Sparkles} loading={pending} onClick={async () => {
        setPending(true); setError("");
        try { setItems((await aiRequest<{recommendations: Recommendation[]}>("", {action:"videos"})).recommendations); }
        catch (err) { setError(err instanceof Error ? err.message : "Could not rank the video library."); }
        finally { setPending(false); }
      }}>{pending ? "Ranking your library…" : "Recommend videos"}</Button></div>
      {error && <p role="alert" className="danger">{error}</p>}
      {items.map(item => <div className="ai-video-suggestion" key={item.id}>
        <div className="stack"><b>{item.title}</b><p>{item.reason}</p><p className="muted"><b>Practice after watching:</b> {item.exercise}</p></div>
        <Button icon={Play} variant="outline" onClick={() => select(item.id)}>Play video</Button>
      </div>)}
  </section>;
}
