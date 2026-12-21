"use client";

import { useTreeStore } from "@/store/useTreeStore";
import { useModLabel, modKey } from "@/lib/platform";

/** 计划只有一个空根节点时，在画布中央给出引导，避免“打开一片空白” */
export function EmptyHint() {
  const tree = useTreeStore((s) => s.tree);
  const mod = useModLabel();
  const nodes = Object.values(tree.nodes).filter((n) => n.parentId !== null && n.text.trim());
  const rootText = tree.nodes[tree.rootId]?.text ?? "";
  if (nodes.length > 0) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
      <div className="pointer-events-auto w-[340px] max-w-[86vw] px-1 text-center">
        <div className="font-serif text-[22px] leading-snug tracking-[-0.02em] text-ink">
          {rootText ? rootText : "a plan grows from here"}
        </div>
        <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
          先倒出脑子里的东西，再给它一个形状。
          <br />
          一个词也是一份计划，长着长成就成了树。
        </p>
        <div className="mt-4 flex items-center justify-center gap-2">
          <kbd className="rounded border border-line bg-card px-1.5 py-1 font-mono text-[10px] text-muted">Enter</kbd>
          <span className="text-2xs text-muted">新建</span>
          <kbd className="ml-2 rounded border border-line bg-card px-1.5 py-1 font-mono text-[10px] text-muted">Tab</kbd>
          <span className="text-2xs text-muted">缩进</span>
          <kbd className="ml-2 rounded border border-line bg-card px-1.5 py-1 font-mono text-[10px] text-muted">{modKey(mod, "K")}</kbd>
          <span className="text-2xs text-muted">命令</span>
        </div>
      </div>
    </div>
  );
}
