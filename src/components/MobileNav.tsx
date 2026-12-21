"use client";

import clsx from "clsx";
import { useTreeStore, type ViewMode } from "@/store/useTreeStore";

const TABS: Array<[ViewMode, string, string]> = [
  ["tree", "Tree", "M2 6h7M9 3v6M4 3v6"],
  ["list", "List", "M2 3h9M2 6h9M2 9h6"],
  ["board", "Board", "M2 2h3v9H2zM6.5 2h3v6h-3z"],
  ["today", "Today", "M6 1c1 3 3 3.5 3 6a3 3 0 0 1-6 0c0-1.5.8-2.5 1.5-3.5.2 1.5 1 2 1.5 3 .5-1.5 0-3 0-5.5z"],
  ["inbox", "Inbox", "M2 3h8l-1 7H3L2 3zM2 6h3l1 1.5h0L7 6h3"],
];

/** 窄屏底部视图导航；桌面端工具栏已有视图切换，这里隐藏 */
export function MobileNav() {
  const view = useTreeStore((s) => s.view);
  const setView = useTreeStore((s) => s.setView);
  return (
    <nav className="flex h-12 shrink-0 items-stretch border-t border-line bg-card sm:hidden">
      {TABS.map(([v, label, d]) => (
        <button
          key={v}
          type="button"
          onClick={() => setView(v)}
          className={clsx(
            "flex flex-1 flex-col items-center justify-center gap-0.5 transition-colors",
            view === v ? "text-ink" : "text-muted"
          )}
        >
          <svg viewBox="0 0 12 12" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
            <path d={d} />
          </svg>
          <span className="text-[9.5px] font-medium uppercase tracking-[0.03em]">{label}</span>
        </button>
      ))}
    </nav>
  );
}
