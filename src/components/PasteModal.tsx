"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { useTreeStore } from "@/store/useTreeStore";
import { previewParse } from "@/lib/parse";
import { useDragPanel } from "@/lib/useDragPanel";

export function PasteModal({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState("");
  const { offset, onPointerDown } = useDragPanel();
  const importPaste = useTreeStore((s) => s.importPaste);
  const preview = text.trim() ? previewParse(text) : null;
  const kind = preview?.kind ?? null;
  const count = preview?.count ?? 0;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const doImport = (mode: "replace" | "merge") => {
    if (count === 0) return;
    importPaste(text, mode);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-ink/25 backdrop-blur-[2px]" onClick={onClose} />
      <div
        className="px-pop relative flex max-h-[82vh] w-[620px] max-w-full flex-col overflow-hidden rounded-[10px] border border-line bg-card shadow-panel"
        style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}
      >
        {/* 头（可拖动） */}
        <div onPointerDown={onPointerDown} className="cursor-move select-none border-b border-line px-4 py-3">
          <div className="font-serif text-[15px] font-medium tracking-[-0.01em]">Paste the mess</div>
          <div className="mt-0.5 text-[11.5px] text-muted">
            粘进一段笔记、清单或 ChatGPT 的回答，自动拆成目标、分支和任务。拖动标题栏可移动面板。
          </div>
        </div>

        {/* 输入 */}
        <div className="min-h-0 flex-1 overflow-auto p-3">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onPaste={(e) => {
              // 让受控值正常更新，这里只做记录，不拦截
              e.stopPropagation();
            }}
            placeholder={"# 开店计划\n## 镜墙与音响\n- [ ] 找两家报价\n- [x] 测试音箱\n\n支持 Markdown 标题、缩进、复选框、\"目标：xxx\" 键值写法"}
            className="h-[220px] w-full resize-none rounded-[6px] border border-line bg-canvas/50 p-3 font-mono text-[12px] leading-[19px] text-ink placeholder:text-muted/80"
            autoFocus
          />
        </div>

        {/* 状态 + 操作 */}
        <div className="flex items-center justify-between gap-3 border-t border-line px-3 py-2.5">
          <div className="flex items-center gap-2 text-[11px]">
            {count > 0 ? (
              <>
                <span className="rounded-[4px] bg-check/10 px-1.5 py-0.5 font-medium text-check">
                  {count} 个节点
                </span>
                <span className="text-muted">{kind}</span>
              </>
            ) : (
              <span className="text-muted">还没识别到内容</span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={onClose}
              className="rounded-[5px] px-2.5 py-1.5 text-[11.5px] font-medium text-soft hover:bg-canvas"
            >
              取消
            </button>
            <button
              onClick={() => doImport("merge")}
              disabled={count === 0}
              className={clsx(
                "rounded-[5px] border px-2.5 py-1.5 text-[11.5px] font-medium transition-colors",
                count > 0
                  ? "border-line bg-card text-ink hover:border-lineStrong"
                  : "cursor-not-allowed border-line text-muted"
              )}
              title="作为新分支并入当前计划"
            >
              并入
            </button>
            <button
              onClick={() => doImport("replace")}
              disabled={count === 0}
              className={clsx(
                "rounded-[5px] px-2.5 py-1.5 text-[11.5px] font-medium transition-colors",
                count > 0 ? "bg-ink text-white hover:bg-ink/90" : "cursor-not-allowed bg-line text-muted"
              )}
              title="用粘贴内容替换当前计划"
            >
              替换
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
