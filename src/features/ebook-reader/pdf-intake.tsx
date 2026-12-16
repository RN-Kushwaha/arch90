"use client";

import { useEffect, useRef, useState } from "react";
import { FileUp, FileText, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PdfIntake({file, choose, disabled}: {file:File|null; choose:(file:File|null)=>void; disabled:boolean}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [dragging,setDragging] = useState(false);
  const [status,setStatus] = useState("");
  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    let task: import("pdfjs-dist").PDFDocumentLoadingTask | undefined;
    setStatus("Preparing preview…");
    async function preview(selected:File) {
      const moduleUrl = "/api/pdf-assets/build/pdf.min.mjs";
      const pdf: typeof import("pdfjs-dist") = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ moduleUrl);
      const bytes = await selected.arrayBuffer();
      if (cancelled) return;
      pdf.GlobalWorkerOptions.workerSrc = "/api/pdf-assets/build/pdf.worker.min.mjs";
      task = pdf.getDocument({data:bytes,isEvalSupported:false});
      const doc = await task.promise;
      const page = await doc.getPage(1);
      if (cancelled || !canvas.current) return;
      const unit = page.getViewport({scale:1});
      const viewport = page.getViewport({scale: Math.min(660/unit.width, 820/unit.height)});
      const surface = canvas.current;
      surface.width = Math.ceil(viewport.width);
      surface.height = Math.ceil(viewport.height);
      await page.render({canvas:surface,viewport}).promise;
      if (!cancelled) setStatus(`Page 1 of ${doc.numPages} · ${Math.ceil(selected.size/1024)} KB`);
    }
    void preview(file).catch(()=>{if(!cancelled)setStatus("Preview unavailable. You can still upload this PDF.");});
    return () => { cancelled=true; void task?.destroy().catch(()=>{}); };
  },[file]);
  return <div className={"pdf-intake"+(dragging?" is-over":"")}
    onDragOver={e=>{e.preventDefault();if(!disabled)setDragging(true);}}
    onDragLeave={()=>setDragging(false)} onDrop={e=>{e.preventDefault();setDragging(false);if(!disabled && e.dataTransfer.files[0])choose(e.dataTransfer.files[0]);}}>
    <input ref={input} type="file" hidden accept=".pdf,application/pdf" onChange={e=>{if(e.target.files?.[0])choose(e.target.files[0]);e.target.value="";}} />
    {file ? <><canvas key={file.name+file.lastModified} ref={canvas} aria-label="First page preview" />
      <div><FileText aria-hidden="true"/><strong>{file.name}</strong><small role="status">{status}</small>
      <Button disabled={disabled} icon={X} type="button" variant="outline" onClick={()=>choose(null)}>Remove file</Button></div></>
    : <button type="button" disabled={disabled} onClick={()=>input.current?.click()}><FileUp size={28} aria-hidden="true"/><strong>Choose or drop a PDF</strong><small>Preview before uploading · Up to 7 MB</small></button>}
  </div>;
}
