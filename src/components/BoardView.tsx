"use client";

import { useTreeStore } from "@/store/useTreeStore";
import { getChildren } from "@/lib/tree";
import clsx from "clsx";
import { useRef, useState } from "react";
import { FlameButton } from "./FlameButton";
import { useLockStore } from "@/store/useLockStore";
import { currentBoardId } from "@/lib/currentBoard";
import { askUnlock, toggleCardLock, maskInfo } from "@/lib/lockUI";

/** Board 视图：每个一级分支一列。列头带进度条，卡片可直接勾选、单击选中 */
export function BoardView() {
  const tree = useTreeStore((s) => s.tree);
  const toggleDone = useTreeStore((s) => s.toggleDone);
  const select = useTreeStore((s) => s.select);
  const selectedId = useTreeStore((s) => s.selectedId);
  const editingId = useTreeStore((s) => s.editingId);
  const addChildTo = useTreeStore((s) => s.addChildTo);
  const startEditing = useTreeStore((s) => s.startEditing);
  const setText = useTreeStore((s) => s.setText);
  const remove = useTreeStore((s) => s.remove);
  const locked = useLockStore((s) => s.locked);
  const unlocked = useLockStore((s) => s.unlocked);
  const revealed = useLockStore((s) => s.revealed);
  const board = currentBoardId();
  const root = tree.nodes[tree.rootId];
  const branches = getChildren(tree, tree.rootId);

  const all = branches.flatMap((b) => getChildren(tree, b.id));
  const doneAll = all.filter((t) => t.done).length;

  return (
    <div className="h-full w-full overflow-auto px-4 py-5 sm:px-6">
      <div className="mx-auto max-w-5xl">
        {/* 目标行 */}
        <div className="mb-4 flex items-baseline gap-2 border-b border-line pb-3">
          <span className="text-2xs uppercase tracking-[0.08em] text-muted">Goal</span>
          <span className="font-serif text-[15px] font-medium tracking-[-0.01em]">
            {root?.text || "未命名计划"}
          </span>
          <span className="ml-auto text-2xs tabular-nums text-muted">
            {doneAll}/{all.length}
          </span>
        </div>

        <div className="flex items-start gap-3 overflow-x-auto pb-4">
          {branches.map((b) => {
            const tasks = getChildren(tree, b.id);
            const done = tasks.filter((t) => t.done).length;
            const pct = tasks.length === 0 ? 0 : Math.round((done / tasks.length) * 100);
            return (
              <div key={b.id} className="group flex w-[248px] shrink-0 flex-col">
                {/* 列头 */}
                <div className="mb-2 px-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[12.5px] font-medium text-ink">{b.text || "未命名"}</span>
                    <span className="shrink-0 text-2xs tabular-nums text-muted">
                      {done}/{tasks.length}
                    </span>
                  </div>
                  <div className="mt-1.5 h-[2px] overflow-hidden rounded-full bg-line">
                    <div
                      className={clsx("h-full rounded-full transition-[width] duration-500 ease-swift", pct === 100 ? "bg-check" : "bg-ink/25")}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {/* 卡片 */}
                <div className="flex flex-col gap-1.5">
                  {tasks.map((t) => {
                    const isSel = selectedId === t.id;
                    const m = maskInfo(locked, unlocked, revealed, board, t.id);
                    const masked = m.masked;
                    const display = m.text ?? t.text;
                    return (
                      <div
                        key={t.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (masked) { askUnlock(board, t.id); return; }
                          if (m.isLocked) {
                            window.dispatchEvent(new CustomEvent("px:toast", { detail: "这张卡已加密，先永久解锁再编辑" }));
                            return;
                          }
                          if (isSel) startEditing(t.id);
                          else select(t.id);
                        }}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          if (masked) askUnlock(board, t.id);
                          else if (!m.isLocked) startEditing(t.id);
                        }}
                        className={clsx(
                          "group/card relative cursor-default rounded-card border bg-card px-2.5 py-2 transition-[box-shadow,border-color] duration-150",
                          isSel ? "border-ink/15 shadow-lift" : "border-line hover:border-lineStrong hover:shadow-card",
                          t.done && "opacity-45"
                        )}
                      >
                        <div className="flex items-start gap-2">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleDone(t.id);
                            }}
                            className={clsx(
                              "mt-[2px] flex h-[15px] w-[15px] shrink-0 items-center justify-center rounded-full border transition-colors",
                              t.done ? "border-check bg-check text-white" : "border-lineStrong text-transparent hover:border-check"
                            )}
                          >
                            <svg viewBox="0 0 12 12" className="h-2.5 w-2.5">
                              <path d="M2.5 6.5l2 2 4.5-4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          </button>
                          {masked ? (
                            <button type="button" onClick={(e) => { e.stopPropagation(); askUnlock(board, t.id); }} className="min-w-0 flex-1 text-left text-[12.5px] text-muted">
                              ••••••••
                            </button>
                          ) : editingId === t.id ? (
                            <BoardInput
                              value={display}
                              onDone={(v) => {
                                if (v && !m.isLocked) setText(t.id, v);
                                startEditing(null);
                              }}
                              onSibling={() => useTreeStore.getState().addSiblingAfter(t.id)}
                            />
                          ) : (
                            <span
                              className={clsx(
                                "min-w-0 flex-1 break-words text-[12.5px] leading-[17px]",
                                t.done ? "text-muted line-through decoration-lineStrong" : "text-ink"
                              )}
                            >
                              {display || "…"}
                            </span>
                          )}
                        </div>
                        <div className="absolute right-6 top-1.5 hidden items-center gap-0.5 group-hover/card:flex">
                          {!masked && !m.isLocked && <FlameButton nodeId={t.id} text={display} compact />}
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); toggleCardLock(board, t.id); }}
                            className={clsx("flex h-5 w-5 items-center justify-center rounded", masked ? "text-warm" : "text-muted hover:text-ink")}
                            title={masked ? "解除 PIN 锁" : "用 PIN 锁住这张卡"}
                          >
                            <svg viewBox="0 0 12 12" className="h-3 w-3">
                              <path d="M3 5V4a3 3 0 0 1 6 0v1M2.5 5h7v5h-7z" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
                            </svg>
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            remove(t.id);
                          }}
                          className="absolute right-1.5 top-1.5 hidden h-4 w-4 items-center justify-center rounded text-muted hover:bg-warm/10 hover:text-warm group-hover/card:flex"
                          title="删除（Delete）"
                        >
                          <svg viewBox="0 0 12 12" className="h-3 w-3">
                            <path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                          </svg>
                        </button>
                      </div>
                    );
                  })}

                  {/* 加卡片 */}
                  <button
                    onClick={() => {
                      const nid = addChildTo(b.id);
                      if (nid) startEditing(nid);
                    }}
                    className="mt-0.5 flex items-center gap-1.5 rounded-[5px] px-2.5 py-1.5 text-[11.5px] text-muted opacity-50 transition-all hover:bg-ink/[0.04] hover:text-ink hover:opacity-100 group-hover:opacity-100"
                  >
                    <svg viewBox="0 0 12 12" className="h-3 w-3">
                      <path d="M6 2.5v7M2.5 6h7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                    </svg>
                    加任务
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** 看板卡片的行内编辑：Enter 提交并新建同级，Esc 取消 */
function BoardInput({
  value,
  onDone,
  onSibling,
}: {
  value: string;
  onDone: (v: string) => void;
  onSibling: () => void;
}) {
  const [draft, setDraft] = useState(value);
  const done = useRef(false);
  const finish = () => {
    if (done.current) return;
    done.current = true;
    onDone(draft.trim());
  };
  return (
    <input
      autoFocus
      value={draft}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (!done.current) finish();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          finish();
          onSibling();
        } else if (e.key === "Escape") {
          e.preventDefault();
          done.current = true;
          onDone("");
        }
      }}
      className="min-w-0 flex-1 bg-transparent text-[12.5px] leading-[17px] outline-none"
    />
  );
}
