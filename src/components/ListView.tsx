"use client";

import { useTreeStore } from "@/store/useTreeStore";
import { FlameButton } from "./FlameButton";
import { useLockStore } from "@/store/useLockStore";
import { currentBoardId } from "@/lib/currentBoard";
import { askUnlock, toggleCardLock, maskInfo } from "@/lib/lockUI";
import { getChildren } from "@/lib/tree";
import clsx from "clsx";
import { useEffect, useRef, useState } from "react";

/** List 视图：大纲式缩进。单击选中、再单击进入编辑，勾选圈与删除按钮独立可点 */
export function ListView() {
  const tree = useTreeStore((s) => s.tree);
  const selectedId = useTreeStore((s) => s.selectedId);
  const editingId = useTreeStore((s) => s.editingId);
  const select = useTreeStore((s) => s.select);
  const startEditing = useTreeStore((s) => s.startEditing);
  const setText = useTreeStore((s) => s.setText);
  const toggleDone = useTreeStore((s) => s.toggleDone);
  const remove = useTreeStore((s) => s.remove);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const locked = useLockStore((s) => s.locked);
  const unlocked = useLockStore((s) => s.unlocked);
  const revealed = useLockStore((s) => s.revealed);
  const board = currentBoardId();

  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const rows: React.ReactNode[] = [];
  const walk = (id: string, depth: number) => {
    const node = tree.nodes[id];
    if (!node) return;
    const kids = getChildren(tree, id);
    const hasKids = kids.length > 0;
    const isSel = selectedId === id;
    const isEdit = editingId === id;
    const isGoal = depth === 0;
    const m = maskInfo(locked, unlocked, revealed, board, id);
    const masked = m.masked;
    const display = m.text ?? node.text;

    rows.push(
      <div
        key={id}
        className={clsx(
          "group flex items-start gap-2 rounded-[5px] py-[5px] pr-2 transition-colors",
          isSel ? "bg-ink/[0.045]" : "hover:bg-ink/[0.025]"
        )}
        style={{ paddingLeft: 6 + depth * 16 }}
        onClick={(e) => {
          e.stopPropagation();
          if (masked) { askUnlock(board, id); return; }
          if (m.isLocked) {
            window.dispatchEvent(new CustomEvent("px:toast", { detail: "这张卡已加密，先永久解锁再编辑" }));
            return;
          }
          if (isSel && !isEdit) startEditing(id);
          else select(id);
        }}
      >
        {/* 折叠三角 */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (hasKids) toggle(id);
          }}
          className={clsx(
            "mt-[3px] flex h-4 w-4 shrink-0 items-center justify-center rounded transition-colors",
            hasKids ? "text-muted hover:text-ink" : "cursor-default text-transparent"
          )}
        >
          <svg viewBox="0 0 12 12" className={clsx("h-3 w-3 transition-transform duration-150", collapsed.has(id) ? "-rotate-90" : "")}>
            <path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        {/* 勾选圈 */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleDone(id);
          }}
          className={clsx(
            "mt-[3px] flex h-[15px] w-[15px] shrink-0 items-center justify-center rounded-full border transition-colors",
            node.done ? "border-check bg-check text-white" : "border-lineStrong text-transparent hover:border-check"
          )}
        >
          <svg viewBox="0 0 12 12" className="h-2.5 w-2.5">
            <path d="M2.5 6.5l2 2 4.5-4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        {isEdit ? (
          <RowInput
            value={node.text}
            isGoal={isGoal}
            onChange={(v) => setText(id, v)}
            onDone={() => startEditing(null)}
            onSibling={() => useTreeStore.getState().addSiblingAfter(id)}
            onChild={() => useTreeStore.getState().addChildTo(id)}
            onOutdent={() => useTreeStore.getState().outdent(id)}
          />
        ) : (
          <span
            className={clsx(
              "min-w-0 flex-1 break-words leading-[19px]",
              isGoal ? "font-serif text-[14.5px] font-medium" : "text-[13px]",
              node.done ? "text-muted line-through decoration-lineStrong" : "text-ink"
            )}
          >
            {masked ? (
              <button type="button" onClick={(e) => { e.stopPropagation(); askUnlock(board, id); }} className="text-muted" title="输入 PIN 解锁">••••••••</button>
            ) : display || "…"}
          </span>
        )}

        {/* 子节点计数 */}
        {hasKids && !isEdit && (
          <span className="mt-[3px] shrink-0 text-2xs tabular-nums text-muted opacity-0 transition-opacity group-hover:opacity-100">
            {kids.filter((k) => k.done).length}/{kids.length}
          </span>
        )}

        {/* PIN 锁 */}
        {!isGoal && !isEdit && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); toggleCardLock(board, id); }}
            className={clsx(
              "mt-[3px] flex h-4 w-4 shrink-0 items-center justify-center rounded opacity-0 transition-all group-hover:opacity-100",
              masked ? "text-warm" : "text-muted hover:text-ink"
            )}
            title={masked ? "解除 PIN 锁" : "用 PIN 锁住这张卡"}
          >
            <svg viewBox="0 0 12 12" className="h-3 w-3">
              <path d="M3 5V4a3 3 0 0 1 6 0v1M2.5 5h7v5h-7z" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
            </svg>
          </button>
        )}

        {/* 火焰：只给叶子步骤 */}
        {!hasKids && !isGoal && !isEdit && !masked && (
          <span className="mt-[1px] shrink-0 opacity-0 transition-opacity group-hover:opacity-100">
            <FlameButton nodeId={id} text={node.text} compact />
          </span>
        )}

        {/* 删除：hover 出现，root 不显示 */}
        {!isGoal && !isEdit && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              remove(id);
            }}
            className="mt-[3px] flex h-4 w-4 shrink-0 items-center justify-center rounded text-muted opacity-0 transition-all hover:bg-warm/10 hover:text-warm group-hover:opacity-100"
            title="删除（Delete）"
          >
            <svg viewBox="0 0 12 12" className="h-3 w-3">
              <path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>
    );
    if (!collapsed.has(id)) kids.forEach((k) => walk(k.id, depth + 1));
  };
  walk(tree.rootId, 0);

  return (
    <div className="h-full w-full overflow-auto px-3 py-5 sm:px-6">
      <div className="mx-auto max-w-2xl">{rows}</div>
    </div>
  );
}

/** 行内编辑：自适应高度；Enter 新建同级、Tab 新建子节点、Shift+Tab 升级 */
function RowInput({
  value,
  onChange,
  onDone,
  onSibling,
  onChild,
  onOutdent,
  isGoal,
}: {
  value: string;
  isGoal?: boolean;
  onChange: (v: string) => void;
  onDone: () => void;
  onSibling: () => void;
  onChild: () => void;
  onOutdent: () => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState(value);
  const finished = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    if (draft.trim().length > 0) onChange(draft.trim());
    onDone();
  };

  return (
    <textarea
      ref={ref}
      rows={1}
      value={draft}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => {
        setDraft(e.target.value);
        e.target.style.height = "auto";
        e.target.style.height = `${e.target.scrollHeight}px`;
      }}
      onBlur={() => {
        if (!finished.current) finish();
      }}
      onKeyDown={(e) => {
        const mod = e.metaKey || e.ctrlKey;
        if (mod && e.key === "Enter") {
          e.preventDefault();
          finish();
          onChild();
          return;
        }
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          finish();
          onSibling();
          return;
        }
        if (e.key === "Tab") {
          e.preventDefault();
          finish();
          if (e.shiftKey) onOutdent();
          else onChild();
          return;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          finished.current = true;
          onDone();
        }
      }}
      className={clsx(
        "min-w-0 flex-1 resize-none bg-transparent leading-[19px] outline-none",
        isGoal ? "font-serif text-[14.5px] font-medium" : "text-[13px]"
      )}
    />
  );
}
