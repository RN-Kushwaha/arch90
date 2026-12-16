"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bell, BellRing, LoaderCircle, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { Snapshot } from "./types";

function NotificationFeed({ due }: { due: number }) {
  const [entries, setEntries] = useState<Snapshot["notifications"]>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/study?view=notifications", { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("Could not load notifications.");
        const rows = await response.json();
        if (!controller.signal.aborted) setEntries(rows);
      } catch {
        if (!controller.signal.aborted) setError("Could not load notifications.");
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);

  return (
    <div className="drawer-body notification-feed">
      {due > 0 && <SheetClose asChild><Link className="notification-review" href="/flashcards">
        <BellRing size={17} aria-hidden="true" /> {due} {due === 1 ? "flashcard" : "flashcards"} due for review
        <ArrowRight size={15} aria-hidden="true" />
      </Link></SheetClose>}
      {error ? <div role="alert">{error} <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => {
        setError(""); setAttempt((value) => value + 1);
      }}>Retry</Button></div> : !entries ? <p role="status" className="notification-loading">
        <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> Loading notifications…
      </p> : entries.length ? <ul>
        {entries.map((entry) => <li key={entry.id}>
          <div className="notification-meta"><strong>{entry.channel}</strong><span>{entry.status}</span></div>
          <p>{entry.message}</p>
          <time dateTime={entry.created_at}>{new Date(entry.created_at).toLocaleString()}</time>
        </li>)}
      </ul> : <div className="notification-empty">
        <Bell aria-hidden="true" size={22} />
        <h3>{due ? "No recent reminders" : "No notifications yet"}</h3>
        <p>Your study reminders will appear here.</p>
      </div>}
    </div>
  );
}

export function NotificationsDrawer({ due }: { due: number }) {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button className="topbar-icon" size="icon" variant="ghost" icon={Bell} aria-label="Notifications" title="Notifications" />
      </SheetTrigger>
      <SheetContent side="right" className="notifications-drawer" closeButton={false} aria-describedby={undefined}>
        <header className="drawer-heading">
          <SheetTitle>Notifications</SheetTitle>
          <SheetClose asChild><Button size="icon" variant="ghost" icon={X} aria-label="Close notifications" /></SheetClose>
        </header>
        <NotificationFeed due={due} />
      </SheetContent>
    </Sheet>
  );
}
