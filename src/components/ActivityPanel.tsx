"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { useTreeStore } from "@/store/useTreeStore";
import type { ActivityEntry } from "@/lib/diffTree";
import { sourceLabel } from "@/lib/diffTree";

function when(at: number): string {
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}

function kindDot(kind: ActivityEntry["kind"]): string {
  if (kind === "remove") return "bg-warm/60";
  if (kind === "done") return "bg-check";
  if (kind === "add") return "bg-ink/40";
  if (kind === "move") return "bg-ink/25";
  return "bg-lineStrong";
}

export function ActivityPanel({ open, onClose, boardId }: { open: boolean; onClose: () => void; boardId: string }) {
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const select = useTreeStore((s) => s.select);
  const setView = useTreeStore((s) => s.setView);
  const tree = useTreeStore((s) => s.tree);

  useEffect(() => {
    if (!open) return;
    const load = () =>
      fetch(`/api/activity?board=${encodeURIComponent(boardId)}`)
        .then((r) => r.json())
        .then((d) => setEntries(Array.isArray(d?.entries) ? d.entries : []))
        .catch(() => {});
    load();
    const id = setInterval(load, 4000);
    return () => clearInterval(id);
  }, [open, boardId]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (open) window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);

  if (!open) return null;

  const jump = (e: ActivityEntry) => {
    if (!e.nodeId || !tree.nodes[e.nodeId]) return;
    select(e.nodeId);
    setView("tree");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-ink/15 backdrop-blur-[1px]" onClick={onClose} />
      <aside className="px-fade-in relative flex h-full w-[340px] max-w-[92vw] flex-col border-l border-line bg-card shadow-panel">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div>
            <div className="font-serif text-[15px] font-medium tracking-[-0.01em]">活动</div>
            <div className="mt-0.5 text-2xs text-muted">
              板 <span className="font-mono">{boardId}</span> · 谁改了什么
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded px-1.5 py-1 text-muted hover:bg-canvas hover:text-ink" title="关闭">
            <svg viewBox="0 0 12 12" className="h-3.5 w-3.5">
              <path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-auto px-4 py-3">
          {entries.length === 0 && (
            <div className="py-12 text-center text-[12px] text-muted">
              还没有改动记录。
              <br />
              动一下卡片，或让 AI 改点什么。
            </div>
          )}
          <div className="flex flex-col">
            {entries.map((e) => {
              const clickable = !!e.nodeId && !!tree.nodes[e.nodeId];
              return (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => jump(e)}
                  className={clsx(
                    "flex w-full items-start gap-2.5 border-b border-line/70 py-2.5 text-left",
                    clickable ? "cursor-pointer" : "cursor-default"
                  )}
                >
                  <span className={clsx("mt-[6px] h-[6px] w-[6px] shrink-0 rounded-full", kindDot(e.kind))} />
                  <span className="min-w-0 flex-1">
                    <span className={clsx("block text-[12px] leading-[18px]", clickable ? "text-ink hover:underline" : "text-soft")}>
                      {e.text}
                    </span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-2xs text-muted">
                      <span className={clsx(
                        "rounded-[3px] px-1 py-[1px]",
                        e.source === "mcp" ? "bg-warm/10 text-warm" : "bg-canvas text-muted"
                      )}>
                        {sourceLabel(e.source)}
                      </span>
                      {when(e.at)}
                      {clickable && " · 点这里在树里定位"}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="border-t border-line px-4 py-2.5 text-2xs leading-relaxed text-muted">
          AI 的改动会标成橙色。断开连接不会删除活动历史。
        </div>
      </aside>
    </div>
  );
}
