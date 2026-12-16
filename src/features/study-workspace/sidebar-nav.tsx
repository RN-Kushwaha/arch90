"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AudioLines, Bookmark, BookOpen, BrainCircuit, ChevronDown, ClipboardCheck,
  Compass, Cpu, FileText, History, LayoutDashboard, LibraryBig, MonitorPlay,
  Network, PenTool, Route, Settings, Sparkles, Target, type LucideIcon,
} from "lucide-react";
import {
  Tooltip, TooltipContent, TooltipProvider, TooltipTrigger,
} from "@/components/ui/tooltip";
import type { Snapshot } from "@/features/study-workspace/types";

const groups = [
  {
    label: "Overview",
    items: [
      { href: "/assessment", icon: Target, label: "Start here" },
      { href: "/dashboard", icon: LayoutDashboard, label: "Dashboard" },
      { href: "/checklist", icon: ClipboardCheck, label: "Study checklist" },
      { href: "/my-roadmap", icon: Route, label: "My roadmap" },
      { href: "/history", icon: History, label: "Learning history" },
    ],
  },
  {
    label: "Practice",
    items: [
      { href: "/knowledge", icon: BookOpen, label: "Knowledge bank" },
      { href: "/flashcards", icon: BrainCircuit, label: "Flashcards" },
      { href: "/mocks", icon: AudioLines, label: "Mock interviews" },
    ],
  },
  {
    label: "AI tools",
    items: [
      { href: "/ai-chat", icon: Sparkles, label: "AI architect chat" },
      { href: "/roadmap", icon: Compass, label: "AI roadmap" },
    ],
  },
  {
    label: "Library",
    items: [
      { href: "/bookmarks", icon: Bookmark, label: "Study materials" },
      { href: "/videos", icon: MonitorPlay, label: "Video library" },
      { href: "/ebook-reader", icon: LibraryBig, label: "E-book library" },
    ],
  },
  {
    label: "Workspace",
    items: [
      { href: "/documents", icon: FileText, label: "Notes" },
      { href: "/diagrams", icon: Network, label: "Diagrams" },
      { href: "/whiteboard", icon: PenTool, label: "Whiteboard" },
    ],
  },
];

const settings = { href: "/settings", icon: Settings, label: "Settings" };
const extraPages = [
  { href: "/subjects", icon: Target, label: "Manage subjects" },
  { href: "/guides", icon: BookOpen, label: "Architecture guide" },
  { href: "/library", icon: LibraryBig, label: "Material library" },
];
export const studyPages = Object.fromEntries(
  [...groups.flatMap((group) => group.items), settings, ...extraPages].map(
    (item) => [item.href.slice(1), item],
  ),
);

type NavItem = { href: string; icon: LucideIcon; label: string };

export function SidebarNav({
  chapters,
  collapsed = false,
  onNavigate,
}: {
  chapters: Snapshot["guideChapters"];
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const chapterActive = pathname.startsWith("/guides/");

  function renderItem({ href, icon: Icon, label }: NavItem) {
    const link = (
      <Link
        href={href}
        className="study-nav-link"
        aria-current={pathname === href ? "page" : undefined}
        aria-label={label}
        onNavigate={onNavigate}
      >
        <Icon aria-hidden="true" />
        <span className="study-nav-label">{label}</span>
      </Link>
    );

    return (
      <li key={href}>
        {collapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>{link}</TooltipTrigger>
            <TooltipContent side="right">{label}</TooltipContent>
          </Tooltip>
        ) : link}
      </li>
    );
  }

  return (
    <TooltipProvider delayDuration={180}>
      <nav className="study-navigation" aria-label="Study workspace">
        <Link className="study-brand" href="/dashboard" aria-label="Arch90 dashboard" onNavigate={onNavigate}>
          <span className="study-brand-mark"><Cpu size={19} aria-hidden="true" /></span>
          <span className="study-nav-label">Arch90</span>
        </Link>
        <div className="study-nav-scroll">
          {groups.map((group) => (
            <div className="study-nav-group" key={group.label}>
              <p className="study-nav-caption study-nav-label" aria-hidden="true">{group.label}</p>
              <ul aria-label={group.label}>{group.items.map(renderItem)}</ul>
            </div>
          ))}
          {chapters.length > 0 && !collapsed && (
            <details className="study-nav-chapters" open={chapterActive}>
              <summary>
                <BookOpen size={16} aria-hidden="true" />
                Guide chapters
                <ChevronDown size={15} aria-hidden="true" />
              </summary>
              <ul aria-label="Guide chapters">
                {chapters.map((chapter) => renderItem({
                  href: `/guides/${chapter.slug}`, icon: BookOpen, label: chapter.title,
                }))}
              </ul>
            </details>
          )}
        </div>
        <ul className="study-nav-footer" aria-label="Preferences">{renderItem(settings)}</ul>
      </nav>
    </TooltipProvider>
  );
}
