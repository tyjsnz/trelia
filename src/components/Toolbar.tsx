"use client";

import { useState } from "react";
import clsx from "clsx";
import { useTreeStore } from "@/store/useTreeStore";
import { toOutline } from "@/lib/tree";
import { PresenceBadge } from "./LiveCursors";
import type { Peer } from "@/lib/presence";

export function Toolbar({
  onOpenMcp,
  boardId = "default",
  presence,
}: {
  onOpenMcp?: () => void;
  boardId?: string;
  presence?: { peers: Peer[]; connected: boolean };
}) {
  const view = useTreeStore((s) => s.view);
  const setView = useTreeStore((s) => s.setView);
  const density = useTreeStore((s) => s.density);
  const setDensity = useTreeStore((s) => s.setDensity);
  const tree = useTreeStore((s) => s.tree);
  const focusId = useTreeStore((s) => s.focusId);
  const setFocus = useTreeStore((s) => s.setFocus);
  const selectedId = useTreeStore((s) => s.selectedId);
  const [toast, setToast] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);

  const nodes = Object.values(tree.nodes);
  const total = nodes.filter((n) => n.parentId !== null && n.text).length;
  const done = nodes.filter((n) => n.parentId !== null && n.done).length;
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2200);
  };

  const exportMd = () => {
    const md = toOutline(tree);
    const blob = new Blob([md], { type: "text/markdown" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "plan.md";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const share = async () => {
    try {
      const r = await fetch("/api/boards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tree, from: boardId }),
      });
      const d = await r.json();
      if (!d?.id) throw new Error("创建失败");
      const url = `${window.location.origin}${window.location.pathname}?board=${d.id}`;
      await navigator.clipboard?.writeText(url);
      flash("分享链接已复制");
    } catch {
      flash("分享失败，请检查本地服务");
    }
  };

  const focusNode = focusId ? tree.nodes[focusId] : null;
  const selectedNode = !focusNode && selectedId ? tree.nodes[selectedId] : null;
  const focusBranchName = focusNode?.text ?? selectedNode?.text ?? null;
  const rootText = tree.nodes[tree.rootId]?.text ?? "";

  return (
    <div className="relative z-20 flex h-11 shrink-0 items-center justify-between border-b border-line bg-card/80 px-3 backdrop-blur-sm">
      {/* 左：标识 + 视图切换 */}
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex items-baseline gap-1.5">
          <span className="font-serif text-[15px] font-semibold tracking-[-0.02em] text-ink">trelia</span>
          <span className="hidden text-2xs uppercase tracking-[0.08em] text-muted sm:inline">beta</span>
        </div>

        <div className="ml-1 hidden rounded-[6px] border border-line p-[2px] sm:flex">
          {(["tree", "list", "board", "today", "inbox"] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={clsx(
                "rounded-[4px] px-2 py-[3px] text-[11px] font-medium uppercase tracking-[0.04em] transition-colors",
                view === v ? (v === "today" ? "bg-warm text-white" : "bg-ink text-white") : "text-muted hover:text-ink"
              )}
            >
              {v}
            </button>
          ))}
        </div>

        {/* 地图样式：Card 卡片 / Compact 纸面大纲行 */}
        {view === "tree" && (
          <div className="hidden items-center gap-1 md:flex" title="切换地图样式：Card 卡片 / Compact 纸面大纲行">
            <span className="text-2xs uppercase tracking-[0.06em] text-muted">Style</span>
            <div className="flex rounded-[5px] border border-line p-[2px]">
              {(["comfort", "compact"] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDensity(d)}
                  className={clsx(
                    "rounded-[3px] px-1.5 py-[2px] text-[10px] font-medium transition-colors",
                    density === d ? "bg-ink/[0.08] text-ink" : "text-muted hover:text-ink"
                  )}
                >
                  {d === "compact" ? "Compact" : "Card"}
                </button>
              ))}
            </div>
          </div>
        )}

        {rootText && (
          <div className="ml-2 hidden max-w-[200px] truncate text-[12px] text-muted lg:block">
            {rootText}
          </div>
        )}
      </div>

      {/* 右：操作 */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        {presence && <PresenceBadge peers={presence.peers} connected={presence.connected} />}
        <div className="hidden sm:contents">
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent("px:paste"))}
          className="rounded-[5px] px-2 py-1 text-[11.5px] font-medium text-soft transition-colors hover:bg-canvas hover:text-ink"
          title="粘贴笔记或 AI 回答，自动生成计划树"
        >
          Paste the mess
        </button>

        {view === "tree" && (
          <button
            type="button"
            onClick={() => setFocus(focusId ? null : selectedId)}
            className={clsx(
              "rounded-[5px] border px-2 py-1 text-[11.5px] font-medium transition-colors",
              focusId
                ? "border-ink/20 bg-ink/[0.04] text-ink"
                : "border-transparent text-soft hover:bg-canvas hover:text-ink"
            )}
            title="只聚焦一个分支，隐藏其余"
          >
            {focusId ? `聚焦：${focusBranchName?.slice(0, 8)} ✕` : "Super Focus"}
          </button>
        )}

        <button
          type="button"
          onClick={onOpenMcp}
          className="rounded-[5px] px-2 py-1 text-[11.5px] font-medium text-soft transition-colors hover:bg-canvas hover:text-ink"
          title="让 ChatGPT / Claude 直接读写这块计划板"
        >
          连接 AI
        </button>

        <button
          type="button"
          onClick={share}
          className="rounded-[5px] px-2 py-1 text-[11.5px] font-medium text-soft transition-colors hover:bg-canvas hover:text-ink"
          title="生成一块新板的分享链接并复制"
        >
          分享
        </button>

        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent("px:access"))}
          className="hidden rounded-[5px] px-2 py-1 text-[11.5px] font-medium text-soft transition-colors hover:bg-canvas hover:text-ink md:block"
          title="权限、成员与 AI 连接"
        >
          权限
        </button>

        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent("px:activity"))}
          className="hidden rounded-[5px] px-2 py-1 text-[11.5px] font-medium text-soft transition-colors hover:bg-canvas hover:text-ink lg:block"
          title="谁改了什么（AI 改动会标出）"
        >
          活动
        </button>

        <button
          type="button"
          onClick={exportMd}
          className="hidden rounded-[5px] px-2 py-1 text-[11.5px] font-medium text-soft transition-colors hover:bg-canvas hover:text-ink md:block"
        >
          导出
        </button>

        <div className="ml-1 flex items-center gap-1.5" title={`${done}/${total} 已完成`}>
          <div className="h-[3px] w-10 overflow-hidden rounded-full bg-line">
            <div
              className="h-full rounded-full bg-check transition-[width] duration-500 ease-swift"
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="text-2xs tabular-nums text-muted">{pct}%</span>
        </div>
        </div>

        {/* 窄屏：把操作收进「更多」 */}
        <div className="relative sm:hidden">
          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            className="rounded-[5px] border border-line px-2 py-1 text-[13px] leading-none text-soft"
            title="更多操作"
          >
            ⋯
          </button>
          {moreOpen && (
            <div className="px-fade-in absolute right-0 top-8 z-30 flex w-36 flex-col rounded-[6px] border border-line bg-card p-1 shadow-panel">
              {[
                ["Paste the mess", () => window.dispatchEvent(new CustomEvent("px:paste"))],
                ["连接 AI", () => onOpenMcp?.()],
                ["分享", share],
                ["权限与连接", () => window.dispatchEvent(new CustomEvent("px:access"))],
                ["活动历史", () => window.dispatchEvent(new CustomEvent("px:activity"))],
                ["导出 Markdown", exportMd],
              ].map(([label, fn]) => (
                <button
                  key={label as string}
                  type="button"
                  onClick={() => { (fn as () => void)(); setMoreOpen(false); }}
                  className="rounded-[4px] px-2 py-1.5 text-left text-[11.5px] text-soft hover:bg-canvas hover:text-ink"
                >
                  {label as string}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {toast && (
        <div className="px-fade-in absolute right-3 top-11 z-30 rounded-[5px] border border-line bg-card px-2.5 py-1.5 text-[11.5px] shadow-panel">
          {toast}
        </div>
      )}
    </div>
  );
}
