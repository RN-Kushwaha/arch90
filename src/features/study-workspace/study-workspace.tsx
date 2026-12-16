"use client";

import { ToastAction } from "@/components/ui/toast";
import { toast } from "@/hooks/use-toast";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { WorkspaceSearch } from "./workspace-search";
import { NotificationsDrawer } from "./notifications-drawer";
import { ThemeMenu } from "./theme-menu";
import {
  ArrowLeft, ArrowUpRight, BrainCircuit, ChevronRight, ClipboardCheck, LayoutDashboard, Menu, Mic,
  RotateCcw, Search, Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { requestStudy } from "@/features/study-workspace/api-client";
import type { Snapshot } from "@/features/study-workspace/types";
import { PendingStudyAction, type Action } from "@/features/study-workspace/study-controls";
import { Checklist } from "@/features/checklist/topic-checklist";
import { Dashboard } from "@/features/dashboard/progress-dashboard";
import { Knowledge } from "@/features/knowledge-bank/question-bank";
import { Recall } from "@/features/flashcards/review-session";
import { Mocks } from "@/features/mock-interviews/interview-session";
import { Library } from "@/features/library/material-library";
import { Preferences } from "@/features/settings/study-preferences";
import { History } from "@/features/activity-history/activity-timeline";
import { SidebarNav, studyPages } from "@/features/study-workspace/sidebar-nav";
import { AccountMenu, type StudyAccount } from "@/features/study-workspace/account-menu";
import Whiteboard from "@/features/whiteboard/drawing-board";
import Diagrams from "@/features/diagrams/architecture-diagrams";
import { GuidePage, Roadmap } from "@/features/roadmap/chapter-guide";
import { Videos } from "@/features/videos/video-library";
import { Books } from "@/features/ebook-reader/book-reader";
import { AiTools, QuickAssist } from "@/features/ai/study-assistant";
import { AiRoadmap } from "@/features/roadmap/personalized-roadmap";
import { Assessment } from "@/features/assessment/skills-assessment";

const descriptions: Record<string, string> = {
  dashboard: "Your study plan at a glance",
  checklist: "Track the decisions you need to defend",
  knowledge: "Explore scenarios and trade-offs",
  flashcards: "Review concepts due for recall",
  mocks: "Practice under interview conditions",
  subjects: "Manage names, aliases and study priorities",
  assessment: "Find skills to sharpen",
  "my-roadmap": "Track chapter progress",
  "ai-chat": "Practice architecture decisions",
  roadmap: "Plan your next study sessions",
  videos: "Find talks and tutorials",
  "ebook-reader": "Your architecture reading list",
  bookmarks: "Saved study resources",
  documents: "Design notes and interview stories",
  library: "Browse saved study materials",
  whiteboard: "Sketch architecture ideas",
  diagrams: "Explore architecture patterns",
  history: "Review your study activity",
  settings: "Preferences, reminders and backups",
  guides: "Study the chapter and practice questions",
};

const libraryKinds: Record<string, string> = {
  library: "", documents: "", bookmarks: "resource",
};
const mobileDestinations = [
  { page: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { page: "checklist", label: "Checklist", icon: ClipboardCheck },
  { page: "flashcards", label: "Flashcards", icon: BrainCircuit },
  { page: "mocks", label: "Mocks", icon: Mic },
];

const sidebarKey = "arch90:sidebar-collapsed";

function WorkspaceLoading({ dashboard }: { dashboard: boolean }) {
  return (
    <div className="workspace-loading" role="status">
      <span className="sr-only">Loading study workspace</span>
      <div aria-hidden="true">
        {dashboard && (
          <div className="metrics">
            {[0, 1, 2, 3].map((n) => (
              <div className="skeleton-card skeleton-metric" key={n}>
                <span /><span /><span />
              </div>
            ))}
          </div>
        )}
        <div className={dashboard ? "dashboard-columns" : "stack"}>
          <div className="skeleton-card skeleton-panel"><span /><span /><span /></div>
          <div className="skeleton-card skeleton-panel"><span /><span /><span /></div>
        </div>
      </div>
    </div>
  );
}

export function StudyWorkspace({
  page, slug, account,
}: {
  page: string;
  slug?: string;
  account: StudyAccount | null;
}) {
  const [data, setData] = useState<Snapshot>();
  const [error, setError] = useState("");

  const [pendingAction, setPendingAction] = useState<Record<string, unknown> | null>(null);
  const busy = !!pendingAction;
  const [retrying, setRetrying] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [quickAssist, setQuickAssist] = useState(false);
  const router = useRouter();
  const [searchOpen, setSearchOpen] = useState(false);
  const isDashboard = page === "dashboard";
  const { label } = studyPages[page];
  const chapters = data?.guideChapters ?? [];

  useEffect(() => {
    setCollapsed(localStorage.getItem(sidebarKey) === "true");
  }, []);

  function toggleSidebar() {
    const next = !collapsed;
    setCollapsed(next);
    localStorage.setItem(sidebarKey, String(next));
  }
  const refreshRequest = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++refreshRequest.current;
    const r = await fetch("/api/study?page=" + encodeURIComponent(page), { cache: "no-store" });
    const json = await r.json();
    if (!r.ok) throw new Error(json.error);
    if (request === refreshRequest.current) setData(json);
  }, [page]);
  useEffect(() => {
    void refresh().catch((e) => setError(e.message));
  }, [refresh]);
  useEffect(() => {
    if (page !== "flashcards" && page !== "ebook-reader") return;
    const onVisible = () => {
      if (document.visibilityState === "visible")
        void refresh().catch((e) => setError(e.message));
    };
    const onBookUpdate = (event: StorageEvent) => {
      if (event.key === "arch90:bookmarks-updated") onVisible();
    };
    if (page === "ebook-reader") window.addEventListener("storage", onBookUpdate);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onVisible);
    return () => {
      window.removeEventListener("storage", onBookUpdate);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onVisible);
    };
  }, [page, refresh]);
  useEffect(() => {
    if (page !== "flashcards" || !data) return;
    const nextDue = data.cards
      .map((card) => Date.parse(card.next_review_at))
      .filter((time) => time > Date.parse(data.now))
      .reduce((earliest, time) => Math.min(earliest, time), Infinity);
    if (!Number.isFinite(nextDue)) return;
    const delay = Math.min(2_147_483_647, Math.max(1000, nextDue - Date.parse(data.now)));
    const timer = setTimeout(() => {
      if (document.visibilityState === "visible")
        void refresh().catch((e) => setError(e.message));
    }, delay);
    return () => clearTimeout(timer);
  }, [data, page, refresh]);
  const act: Action = async (body, text) => {
    setPendingAction(body);
    setError("");
    try {
      const result = await requestStudy<{
        results: { channel: string; status: string; message: string }[];
        duplicate: boolean;
        count: number;
      }>(body);
      let feedback = text;
      let variant: "success" | "warning" | "info" | "destructive" = "success";
      if (body.action === "notification-test") {
        feedback = result.results.map(r => r.channel + ": " + r.message).join(" · ") || "Enable a notification channel first.";
        if (result.results.some(r => r.status === "failed")) variant = "destructive";
        else if (!result.results.length || result.results.some(r => !["sent", "submitted"].includes(r.status))) variant = "warning";
      } else if (body.action === "import") {
        feedback = result.duplicate ? "This import is already saved." : `Imported ${result.count} data groups.`;
        if (result.duplicate) variant = "info";
      }
      try {
        await refresh();
        if (feedback) toast({ variant, title: feedback });
      } catch {
        setError("Saved, but the refreshed view could not load. Refresh data to see the latest changes.");
        toast({ variant: "warning", title: "Saved · refresh needed" });
      }
      return true;
    } catch (e) {
      const reason = e instanceof Error ? e.message : "Request failed";
      toast({ variant: "destructive", title: "Action failed", description: reason, duration: Infinity,
        action: <ToastAction altText="Refresh workspace data" onClick={() => void retry()}>Refresh</ToastAction> });
      if (!data) setError(reason);
      return false;
    } finally {
      setPendingAction((current) => current === body ? null : current);
    }
  };

  async function retry() {
    setRetrying(true);
    try {
      await refresh();
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load the study workspace.");
    } finally {
      setRetrying(false);
    }
  }

  return (
    <div className={`app-shell${collapsed ? " sidebar-collapsed" : ""}`}>
      <a className="workspace-skip" href="#study-main">Skip to content</a>
      <aside className="study-sidebar" id="desktop-study-nav">
        <SidebarNav chapters={chapters} collapsed={collapsed} />
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="topbar-start">
            <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
              <SheetTrigger asChild>
                <Button className="mobile-nav-button topbar-icon" variant="ghost" size="icon" aria-label="Open navigation">
                  <Menu aria-hidden="true" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="study-navigation-drawer" aria-describedby={undefined}>
                <SheetTitle className="sr-only">Study navigation</SheetTitle>
                <SidebarNav chapters={chapters} onNavigate={() => setMenuOpen(false)} />
                <div className="mobile-menu-tools">
                  <Button variant="ghost" onClick={() => { setMenuOpen(false); setQuickAssist(true); }}>
                    <Sparkles aria-hidden="true" /> Quick Assist
                  </Button>
                  <ThemeMenu />
                </div>
              </SheetContent>
            </Sheet>
            <Button
              className="desktop-nav-button topbar-icon"
              variant="ghost"
              size="icon"
              onClick={toggleSidebar}
              aria-controls="desktop-study-nav"
              aria-expanded={!collapsed}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              <Menu aria-hidden="true" />
            </Button>
            <Button variant="ghost" size="icon" icon={ArrowLeft} className="topbar-icon workspace-back" aria-label="Go back" title="Go back"
              onClick={() => {
                if (window.history.length > 1) router.back();
                else router.replace(page === "guides" ? "/my-roadmap" : "/dashboard");
              }} />
            <div className="topbar-page">
              <h1 className="topbar-title">{page === "guides" ? chapters.find((chapter) => chapter.slug === slug)?.title ?? label : label}</h1>
              <p>{descriptions[page]}</p>
            </div>
          </div>
          <div className="topbar-actions">
            <div className="desktop-scenario-search"><WorkspaceSearch chapters={chapters} /></div>
            <Popover open={searchOpen} onOpenChange={setSearchOpen}>
              <PopoverTrigger asChild>
                <Button className="mobile-search-button topbar-icon" size="icon" variant="ghost" aria-label="Search workspace">
                  <Search aria-hidden="true" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="scenario-search-popover" align="end" aria-label="Scenario search">
                <WorkspaceSearch chapters={chapters} onNavigate={() => setSearchOpen(false)} />
              </PopoverContent>
            </Popover>
            <Button className="quick-assist-button" variant="outline" size="sm" onClick={() => setQuickAssist(true)} aria-label="Quick Assist" title="Quick Assist">
              <Sparkles aria-hidden="true" /> <span>Quick Assist</span>
            </Button>
            <NotificationsDrawer due={data?.dueCount ?? 0} />
            <span className="topbar-divider" aria-hidden="true" />
            <ThemeMenu />
            <AccountMenu account={account} />
          </div>
        </header>
        {quickAssist && <QuickAssist close={() => setQuickAssist(false)} />}
        <main id="study-main" tabIndex={-1}>
          {(isDashboard || page === "guides") && <div className="page-heading">
            {page === "guides" && (
              <Link href="/my-roadmap" className="page-parent">My roadmap <ChevronRight size={13} aria-hidden="true" /></Link>
            )}
            {isDashboard && (
              <Button className="dashboard-header-action" asChild size="sm">
                <Link href="/mocks">
                  <Mic aria-hidden="true" /> Start a mock <ArrowUpRight aria-hidden="true" />
                </Link>
              </Button>
            )}
          </div>}
          {error && (
            <div role="alert" className="notice error">
              {error}
              <Button variant="outline" size="sm" onClick={() => void retry()} disabled={retrying}>
                <RotateCcw className={retrying ? "animate-spin" : ""} aria-hidden="true" />
                {retrying ? "Refreshing…" : "Refresh data"}
              </Button>
            </div>
          )}
          {!data ? (
            (!error || retrying) && <WorkspaceLoading dashboard={isDashboard} />
          ) : (
            <>
              {busy && (
                <div className="workspace-saving" role="status">
                  <span className="sr-only">Saving changes</span>
                </div>
              )}
              <PendingStudyAction.Provider value={pendingAction}>
              <div data-study-page={page === "whiteboard" ? undefined : page} aria-busy={busy} className={busy ? "working" : ""}>
                {page === "checklist" && <Checklist data={data} act={act} />}
                {isDashboard && <Dashboard data={data} />}
                {page === "knowledge" && <Knowledge data={data} act={act} />}
                {page === "flashcards" && <Recall data={data} act={act} />}
                {page === "mocks" && <Mocks data={data} act={act} refresh={refresh} />}
                {page in libraryKinds && <Library data={data} act={act} initialKind={libraryKinds[page]} notesOnly={page === "documents"} />}
                {page === "my-roadmap" && <Roadmap data={data} />}
                {page === "assessment" && <Assessment data={data} act={act} />}
                {page === "videos" && <Videos data={data} act={act} />}
                {page === "ebook-reader" && <Books act={act} data={data} refresh={refresh} />}
                {page === "ai-chat" && <AiTools />}
                {page === "roadmap" && <AiRoadmap />}
                {page === "settings" && <Preferences data={data} act={act} />}
                {page === "history" && <History />}
                {page === "whiteboard" && <Whiteboard />}
                {page === "diagrams" && <Diagrams />}
                {page === "guides" && <GuidePage data={data} slug={slug || ""} />}
              </div>
              </PendingStudyAction.Provider>
            </>
          )}
        </main>
        <nav className="mobile-study-nav" aria-label="Study shortcuts">
          {mobileDestinations.map(({ page: destination, label, icon: Icon }) => (
            <Link key={destination} href={`/${destination}`} aria-current={page === destination ? "page" : undefined}>
              <Icon size={19} aria-hidden="true" />
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
