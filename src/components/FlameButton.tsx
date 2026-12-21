"use client";

import clsx from "clsx";
import { useTreeStore } from "@/store/useTreeStore";
import { useFlameStore } from "@/store/useFlameStore";
import { branchOf, MAX_FLAMES } from "@/lib/flames";
import { currentBoardId } from "@/lib/currentBoard";
import { FlameIcon } from "./FlameIcon";

/**
 * 给一个步骤点火 / 熄焰。三个视图共用。
 * 只对叶子步骤渲染（调用方负责判断），符合「Goals lead. Only steps get checked off.」
 */
export function FlameButton({ nodeId, text, compact }: { nodeId: string; text: string; compact?: boolean }) {
  const tree = useTreeStore((s) => s.tree);
  const has = useFlameStore((s) => s.has);
  const toggle = useFlameStore((s) => s.toggle);
  const count = useFlameStore((s) => s.day.items.length);
  const boardId = currentBoardId();
  const lit = has(boardId, nodeId);

  const onClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    const r = toggle({ boardId, nodeId, text, branch: branchOf(tree, nodeId) });
    if (r === "full") {
      window.dispatchEvent(new CustomEvent("px:toast", { detail: `今天最多 ${MAX_FLAMES} 件事，先关掉一件再点` }));
    } else if (r === "added") {
      window.dispatchEvent(new CustomEvent("px:toast", { detail: "已加入 Today · 只有你能看见" }));
    }
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        "flex shrink-0 items-center justify-center rounded border transition-colors",
        compact ? "h-5 w-5 border-transparent" : "h-6 w-6 border-line bg-card shadow-card",
        lit
          ? "border-warm/30 bg-warm/10 text-warm"
          : "text-muted hover:border-warm hover:text-warm",
        !lit && count >= MAX_FLAMES && "opacity-40"
      )}
      title={lit ? "熄掉火焰（移出 Today）" : "点火：把这件事放进 Today"}
    >
      <FlameIcon lit={lit} className={compact ? "h-2.5 w-2.5" : "h-3 w-3"} />
    </button>
  );
}
