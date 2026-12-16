"use client";
import Link from "next/link";
import { ArrowRight, BookOpen, ListChecks, PencilRuler, MessagesSquare, LibraryBig } from "lucide-react";
import { Empty } from "@/features/study-workspace/study-controls";
import {Card,CardHeader,CardTitle,CardContent} from "@/components/ui/card";
import type { Snapshot } from "@/features/study-workspace/types";
import type {Guide} from "@/features/roadmap/guide-types";
export function GuidePage({data,slug}:{data:Snapshot;slug:string}) {
 const material=data.materials.find(m=>m.id==="guide-"+slug);
 if(!material)return <p>Guide not found.</p>;
 let guide:Guide;try{guide=JSON.parse(material.content)}catch{return <p>Unable to read this guide.</p>}
 return <div className="stack"><Card><CardHeader><CardTitle>{guide.title}</CardTitle><p>{guide.description}</p></CardHeader><CardContent><h3 className="workspace-section-title"><ListChecks size={18} aria-hidden="true"/>What to learn</h3><ul className="list-disc pl-5">{guide.whatToLearn.map(x=><li key={x}>{x}</li>)}</ul></CardContent></Card><Card><CardHeader><CardTitle className="workspace-section-title"><PencilRuler size={18} aria-hidden="true"/>Practical exercise</CardTitle></CardHeader><CardContent><p>{guide.poc}</p></CardContent></Card><Card><CardHeader><CardTitle className="workspace-section-title"><MessagesSquare size={18} aria-hidden="true"/>Interview questions</CardTitle></CardHeader><CardContent><ul className="list-disc pl-5">{guide.interviewQuestions.map(x=><li key={x}>{x}</li>)}</ul><Link className="text-primary underline" href="/knowledge">Explore the knowledge bank</Link></CardContent></Card><Card><CardHeader><CardTitle className="workspace-section-title"><LibraryBig size={18} aria-hidden="true"/>Skills and resources</CardTitle></CardHeader><CardContent><p>{guide.skills.map(x=>x.name).join(' · ')}</p>{guide.resources.map(x=><p key={x.url}><a href={x.url} target="_blank" rel="noreferrer" className="text-primary underline">{x.name}</a></p>)}</CardContent></Card></div>;
}

export function Roadmap({ data }: { data: Snapshot }) {
  const guides = data.materials.filter((material) => material.kind === "guide")
    .sort((a, b) => (JSON.parse(a.content).subjectPriority ?? 2) - (JSON.parse(b.content).subjectPriority ?? 2) || parseInt(a.title) - parseInt(b.title));

  if (!guides.length) {
    return (
      <Card>
        <Empty>Choose a subject in <Link className="underline" href="/assessment">Start here</Link> to create your first chapter.</Empty>
      </Card>
    );
  }

  return (
    <div className="roadmap-grid">
      {guides.map((guide) => {
        const slug = guide.id.slice(6);
        const topics = data.topics.filter((topic) => topic.source === "legacy-guide:" + slug || topic.source === "learning-track:" + slug);
        const done = topics.filter((topic) => topic.completed).length;
        return (
          <Link href={"/guides/" + slug} className="roadmap-card" key={guide.id}>
            <div className="split">
              <span className="panel-icon"><BookOpen size={18} aria-hidden="true" /></span>
              <ArrowRight size={17} className="roadmap-arrow" aria-hidden="true" />
            </div>
            <h2>{guide.title}</h2>
            <p>{done} of {topics.length} skills completed</p>
            <small className="roadmap-next">{topics.find(topic=>!topic.completed)?.title ?? (topics.length ? "Chapter complete" : "Open chapter")}</small>
            <div className="roadmap-progress" aria-hidden="true">
              <span style={{ width: (topics.length ? done / topics.length * 100 : 0) + "%" }} />
            </div>
          </Link>
        );
      })}
    </div>
  );
}
