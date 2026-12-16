"use client";

import { useEffect, useState } from "react";
import { GripVertical, Pencil, Archive, Undo2, Plus } from "lucide-react";
import type { Snapshot } from "@/features/study-workspace/types";
import { Button } from "@/components/ui/button";
import { usePendingAction, type Action } from "@/features/study-workspace/study-controls";
import type { Subject } from "./catalog";

export function SubjectManager({data,act}:{data:Snapshot;act:Action}) {
  const [editing,setEditing] = useState<string|null>(null);
  const busy = !!usePendingAction("subject-save");
  const [dragging,setDragging] = useState("");
  const [over,setOver] = useState(0);
  function change(s: Subject, priority: number, archived: boolean) {
    return act({action:"subject-save", id:s.id, name:s.name, aliases:s.aliases, priority, archived, version:data.subjectVersion},
      archived ? "Subject removed." : s.archived ? "Subject restored." : "Priority updated.");
  }
  useEffect(() => {
    if (!dragging) return;
    const laneAt = (e: PointerEvent) => Number(document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-lane]")?.getAttribute("data-lane"));
    const move = (e: PointerEvent) => setOver(laneAt(e));
    const cancel = () => { setDragging(""); setOver(0); };
    const drop = (e: PointerEvent) => {
      const priority = laneAt(e);
      const item = data.subjects?.find(s => s.id === dragging);
      if (item && priority >= 1 && priority <= 3 && item.priority !== priority) void change(item,priority,false);
      cancel();
    };
    window.addEventListener("pointermove",move);
    window.addEventListener("pointerup",drop);
    window.addEventListener("pointercancel",cancel);
    return () => {
      window.removeEventListener("pointermove",move);
      window.removeEventListener("pointerup",drop);
      window.removeEventListener("pointercancel",cancel);
    };
  }, [dragging,data,act]);
  function form(s?:Subject) {
    return <form className="track-setup assessment-group" onSubmit={async e=>{
      e.preventDefault();
      const fields=new FormData(e.currentTarget);
      if(await act({action:"subject-save",version:data.subjectVersion,id:s?.id,name:fields.get("name"),
        aliases:String(fields.get("aliases")).split(",").map(a=>a.trim()).filter(Boolean),
        priority:Number(fields.get("priority")),archived:s?.archived ?? false},"Subject saved.")) setEditing(null);
    }}>
      <label>Subject name<input name="name" defaultValue={s?.name} maxLength={60} required /></label>
      <label>Aliases (comma-separated)<input name="aliases" defaultValue={s?.aliases.join(", ")} placeholder="ReactJS, React.js" /></label>
      <label>Study priority<select name="priority" defaultValue={s?.priority ?? 2}><option value={1}>High</option><option value={2}>Normal</option><option value={3}>Low</option></select></label>
      <div className="toolbar"><Button disabled={busy}>Save subject</Button><Button type="button" variant="outline" onClick={()=>setEditing(null)}>Cancel</Button></div>
    </form>;
  }
  return <details className="subject-planner" id="subject-priorities">
    <summary>Organize subjects <span>{data.subjects?.filter(s => !s.archived).length} active</span></summary>
    <div className="planner-body"><div className="split"><p>Drag a subject to a priority, or use Edit.</p>
    <Button icon={Plus} onClick={()=>setEditing("")}>Add subject</Button></div>
    {editing==="" && form()}
    <div className="priority-lanes">{["High","Normal","Low","Removed"].map((label,index)=>{
      const priority = index+1;
      const entries = data.subjects?.filter(s => priority===4 ? s.archived : !s.archived && s.priority===priority) ?? [];
      if(priority===4 && !entries.length) return null;
      return <section key={label} data-lane={priority} className={over===priority ? "priority-lane drag-over":"priority-lane"}>
        <h3>{label} <small>{entries.length}</small></h3>
        {entries.map(s=><div className="subject-chip" key={s.id}>
          {!s.archived && <span className="drag-grip" title="Drag to change priority" aria-hidden="true"
            onPointerDown={e=>{if(!busy){ e.preventDefault(); setDragging(s.id); }}}><GripVertical size={16}/></span>}
          <strong>{s.name}</strong>
          <button type="button" aria-label={"Edit "+s.name} onClick={()=>setEditing(s.id)} title={"Edit "+s.name}><Pencil size={16}/></button>
          <button type="button" disabled={busy} title={s.archived?"Restore subject":"Remove from study"} aria-label={(s.archived?"Restore ":"Remove ")+s.name} onClick={()=>void change(s,s.priority,!s.archived)}>{s.archived?<Undo2 size={16}/>:<Archive size={16}/>}</button>
        </div>)}
      </section>;
    })}</div>
    {editing && form(data.subjects?.find(s => s.id===editing))}
    </div></details>;
}
