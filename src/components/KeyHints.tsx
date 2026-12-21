"use client";

import { useModLabel, modEnter, modShift, modKey } from "@/lib/platform";
import { useTreeStore } from "@/store/useTreeStore";

export function KeyHints() {
  const mod = useModLabel();
  const view = useTreeStore((s) => s.view);
  const hints: Array<[string, string]> = view === "today"
    ? [["F", "点火 / 熄焰"], ["1–3", "今天最多三件"], [modKey(mod, "4"), "Today"], [modKey(mod, "K"), "命令"]]
    : view === "inbox"
    ? [["Enter", "收一条"], [modShift(mod, "K"), "快速收集"], [modKey(mod, "5"), "Inbox"], [modKey(mod, "K"), "命令"]]
    : [
    ["Enter", "同级"],
    [modEnter(mod), "子节点"],
    ["Tab", "缩进 / 子节点"],
    ["F2", "编辑"],
    ["Delete", "删除"],
    [modShift(mod, "F"), "聚焦"],
    [modKey(mod, "K"), "命令"],
    ];

  return (
    <div className="hidden h-8 shrink-0 items-center gap-3 border-t border-line bg-card/60 px-3 text-2xs text-muted sm:flex">
      <span className="hidden shrink-0 sm:inline">
        {view === "today"
          ? "火焰只存在这台浏览器里 · 分享链接看不到"
          : view === "inbox"
          ? "Inbox 只存在这台浏览器里 · 一行一条，先不做决定"
          : "拖空白处移动画布 · 滚轮缩放"}
      </span>
      <div className="ml-auto flex items-center gap-2.5 overflow-hidden">
        {hints.map(([k, label]) => (
          <span key={k} className="flex shrink-0 items-center gap-1">
            <kbd className="rounded border border-line bg-card px-[3px] py-[1px] font-mono text-[9px] leading-[13px] text-soft">
              {k}
            </kbd>
            <span className="hidden lg:inline">{label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
