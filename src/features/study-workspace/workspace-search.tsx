"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, BookOpen, LoaderCircle, Search, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { categories, type CategoryId } from "./categories";
import { studyPages } from "./sidebar-nav";
import type { Snapshot } from "./types";

type Scenario = { id: string; question: string; category_id: CategoryId };
type Result = { href: string; label: string; type: string; icon: LucideIcon };

function matches(label: string, query: string) {
  const text = label.normalize("NFKC").toLowerCase();
  return query.normalize("NFKC").toLowerCase().split(/\s+/).every((word) => text.includes(word));
}

export function WorkspaceSearch({
  chapters,
  onNavigate,
}: {
  chapters: Snapshot["guideChapters"];
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const listId = useId();
  const [value, setValue] = useState("");
  const [open, setOpen] = useState(false);
  const [activeHref, setActiveHref] = useState("");
  const [lookup, setLookup] = useState<{ query: string; scenarios: Scenario[]; failed: boolean }>();
  const query = value.trim();
  const canSuggest = query.length >= 2 && /[\p{L}\p{N}]/u.test(query);
  const searching = open && canSuggest && lookup?.query !== query;
  const scenarioSearchFailed = lookup?.query === query && lookup.failed;
  const visible = open && !!query;

  useEffect(() => {
    if (!open || !canSuggest || lookup?.query === query) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/study?" + new URLSearchParams({ view: "suggest", q: query }), {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Suggestions could not load");
        const scenarios: Scenario[] = await response.json();
        if (!controller.signal.aborted) setLookup({ query, scenarios, failed: false });
      } catch {
        if (!controller.signal.aborted) setLookup({ query, scenarios: [], failed: true });
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [canSuggest, lookup?.query, open, query]);

  const knowledge = "/knowledge?" + new URLSearchParams({ q: query });
  const pages: Result[] = [
    ...Object.values(studyPages).filter(({ href }) => href !== "/guides")
      .map(({ href, label, icon }) => ({ href, label, icon, type: "Page" })),
    ...chapters.map(({ slug, title }) => ({
      href: "/guides/" + encodeURIComponent(slug), label: title, icon: BookOpen, type: "Guide",
    })),
  ].filter(({ label }) => matches(label, query)).slice(0, 5);
  const scenarios: Result[] = lookup?.query === query
    ? lookup.scenarios.map((scenario) => ({
        href: knowledge + "&" + new URLSearchParams({ scenario: scenario.id }),
        label: scenario.question,
        type: categories.find(({ id }) => id === scenario.category_id)?.short ?? "Scenario",
        icon: BookOpen,
      }))
    : [];
  const results: Result[] = [
    ...pages,
    ...scenarios,
    { href: knowledge, label: `Search all scenarios for “${query}”`, icon: Search, type: "" },
  ];

  const active = results.findIndex((result) => result.href === activeHref);
  useEffect(() => {
    if (visible && active >= 0) {
      document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
    }
  }, [active, listId, visible]);

  function navigate(href: string) {
    setOpen(false);
    setActiveHref("");
    setValue("");
    setLookup(undefined);
    router.push(href);
    onNavigate?.();
  }

  return (
    <div className="workspace-search" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) {
        setOpen(false);
        setActiveHref("");
      }
    }}>
      <form className="global-search" role="search" aria-label="Search workspace" onSubmit={(event) => {
        event.preventDefault();
        if (query) navigate((visible ? results[active]?.href ?? pages[0]?.href : undefined) ?? knowledge);
      }}>
        <input
          role="combobox"
          aria-label="Search workspace"
          aria-autocomplete="list"
          aria-expanded={visible}
          aria-controls={visible ? listId : undefined}
          aria-activedescendant={visible && results[active] ? `${listId}-${active}` : undefined}
          placeholder="Search workspace"
          autoComplete="off"
          maxLength={500}
          value={value}
          onFocus={() => {
            if (lookup?.failed) setLookup(undefined);
            setOpen(true);
          }}
          onChange={(event) => {
            setValue(event.target.value);
            setLookup(undefined);
            setActiveHref("");
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape" && visible) {
              event.preventDefault();
              event.stopPropagation();
              setOpen(false);
              setActiveHref("");
            }
            if (query && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
              event.preventDefault();
              setOpen(true);
              const direction = event.key === "ArrowDown" ? 1 : -1;
              const next = active < 0 ? (direction === 1 ? 0 : results.length - 1)
                : (active + direction + results.length) % results.length;
              setActiveHref(results[next].href);
            }
          }}
        />
        <Button size="icon" variant="ghost" type="submit" className={searching ? "workspace-search-submit search-pending" : "workspace-search-submit"}
          icon={searching ? LoaderCircle : Search} aria-label="Search" title="Search" />
      </form>
      {visible && (
        <div className="workspace-search-popover">
          <p className="workspace-search-status" role="status">
            {searching ? "Finding scenarios…" : scenarioSearchFailed ? "Scenario suggestions are unavailable." :
              pages.length || scenarios.length ? `${pages.length + scenarios.length} suggestions` : "No suggestions"}
          </p>
          <ul id={listId} role="listbox" aria-label="Search suggestions">
            {results.map(({ href, label, type, icon: Icon }, index) => (
              <li key={href} id={`${listId}-${index}`} role="option"
                aria-selected={active === index}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => navigate(href)}>
                <Icon size={16} aria-hidden="true" />
                <span className="search-result-label">{label}</span>
                {type ? <small>{type}</small> : <ArrowUpRight size={14} aria-hidden="true" />}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
