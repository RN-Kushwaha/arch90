"use client";

import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { studyDate } from "./study-date";

export function TargetDatePicker({value, change, timezone}:{value:string;change:(s:string)=>void;timezone:string}) {
  const [open,setOpen] = useState(false);
  function pick(date:string) {change(date);setOpen(false);}
  const today = studyDate(new Date().toISOString(),timezone);
  return <div className="target-date"><span>Target date</span>
    <Popover open={open} onOpenChange={setOpen}><PopoverTrigger asChild>
      <Button icon={CalendarDays} type="button" variant="outline" aria-label={"Target date: "+(value || "Choose date")}>{value || "Choose date"}</Button>
    </PopoverTrigger><PopoverContent align="start" className="date-picker">
      <label>Choose a date<input type="date" value={value} onChange={e=>pick(e.target.value)} /></label>
      <div>{[[0,"Today"],[1,"Tomorrow"],[7,"Next week"]].map(([days,label])=>{
        const date = new Date(today+"T12:00:00Z");
        date.setUTCDate(date.getUTCDate()+Number(days));
        return <Button key={label} type="button" variant="outline" onClick={()=>pick(date.toISOString().slice(0,10))}>{label}</Button>;
      })}<Button variant="ghost" type="button" onClick={()=>pick("")}>Clear</Button></div>
    </PopoverContent></Popover></div>;
}
