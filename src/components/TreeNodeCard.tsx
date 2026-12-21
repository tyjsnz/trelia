"use client";

import { memo, useEffect, useRef, useState, useCallback } from "react";
import { Handle, Position, NodeProps } from "reactflow";
import clsx from "clsx";
import { useTreeStore } from "@/store/useTreeStore";
import { widthForDepth, type Density } from "@/lib/layout";
import { FlameButton } from "./FlameButton";
import { useLockStore } from "@/store/useLockStore";
import { currentBoardId } from "@/lib/currentBoard";
import { askUnlock, toggleCardLock, maskInfo } from "@/lib/lockUI";

export interface CardData {
  label: string;
  done: boolean;
  collapsed: boolean;
  hasChildren: boolean;
  depth: number;
  density: Density;
  childCount: number;
}

/** 自适应高度的编辑框：内容变化时自动撑高；同时承载编辑态快捷键 */
function AutoText({
  value,
  onChange,
  onSubmit,
  onCancel,
  onSibling,
  onChild,
  onOutdent,
  placeholder,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
  onSibling: () => void;
  onChild: () => void;
  onOutdent: () => void;
  placeholder?: string;
  className?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const finished = useRef(false);

  const resize = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
    resize();
  }, [resize]);

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    onSubmit();
  };

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      placeholder={placeholder}
      onChange={(e) => {
        onChange(e.target.value);
        resize();
      }}
      onClick={(e) => e.stopPropagation()}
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
          onSibling(); // 大纲手感：回车新建同级
          return;
        }
        if (e.key === "Tab") {
          e.preventDefault(); // 阻止浏览器把焦点移到下一个按钮
          finish();
          if (e.shiftKey) onOutdent();
          else onChild(); // Tab 新建子节点
          return;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          finished.current = true;
          onCancel();
        }
        // Shift+Enter 走 textarea 默认行为 = 换行
      }}
      className={clsx(
        "w-full resize-none bg-transparent outline-none placeholder:text-muted/70",
        className
      )}
    />
  );
}

function TreeNodeCardInner({ id, data }: NodeProps<CardData>) {
  const { label, done, collapsed, hasChildren, depth, density, childCount } = data;
  const compact = density === "compact";
  const editingId = useTreeStore((s) => s.editingId);
  const selectedId = useTreeStore((s) => s.selectedId);
  const setText = useTreeStore((s) => s.setText);
  const startEditing = useTreeStore((s) => s.startEditing);
  const select = useTreeStore((s) => s.select);
  const addChildTo = useTreeStore((s) => s.addChildTo);
  const toggleCollapse = useTreeStore((s) => s.toggleCollapse);
  const toggleDone = useTreeStore((s) => s.toggleDone);
  const remove = useTreeStore((s) => s.remove);
  const rootId = useTreeStore((s) => s.tree.rootId);
  const locked = useLockStore((s) => s.locked);
  const unlocked = useLockStore((s) => s.unlocked);
  const revealed = useLockStore((s) => s.revealed);
  const board = currentBoardId();
  const m = maskInfo(locked, unlocked, revealed, board, id);
  const masked = m.masked;
  const display = m.text ?? label;

  const isEditing = editingId === id;
  const isSelected = selectedId === id;
  const [draft, setDraft] = useState(display);
  useEffect(() => {
    if (isEditing) setDraft(display);
  }, [isEditing, display]);

  const commit = useCallback(() => {
    const v = draft.trim();
    if (v.length > 0 && !m.isLocked) setText(id, v);
    startEditing(null);
  }, [draft, id, m.isLocked, setText, startEditing]);

  const onSibling = () => useTreeStore.getState().addSiblingAfter(id);
  const onChild = () => useTreeStore.getState().addChildTo(id);
  const onOutdent = () => useTreeStore.getState().outdent(id);

  const isGoal = depth <= 0;
  const isBranch = depth === 1;
  const width = widthForDepth(depth, density);

  const body = (
    <>
      <Handle type="target" position={Position.Left} className="!h-1.5 !w-1.5 !border-none !bg-lineStrong" />
      <Handle type="source" position={Position.Right} className="!h-1.5 !w-1.5 !border-none !bg-lineStrong" />

      {/* compact：左侧细竖线做层级引导，选中时加深，替代描边卡片 */}
      {compact && (
        <span
          className={clsx(
            "pointer-events-none absolute bottom-1.5 left-0 top-1.5 w-[2px] rounded-full transition-colors",
            isSelected ? "bg-ink/50" : isGoal ? "bg-ink/20" : isBranch ? "bg-line" : "bg-transparent"
          )}
        />
      )}

      <div className="flex min-w-0 flex-1 items-start gap-2">
        {/* 折叠三角：两种密度共用，紧凑模式下尺寸更小 */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (hasChildren) toggleCollapse(id);
          }}
          className={clsx(
            "flex shrink-0 items-center justify-center rounded transition-colors",
            compact ? "mt-[3px] h-3.5 w-3.5" : "mt-[2px] h-4 w-4",
            hasChildren ? "text-muted hover:bg-ink/[0.05] hover:text-ink" : "cursor-default text-transparent"
          )}
          title={hasChildren ? (collapsed ? "展开" : "折叠") : undefined}
          tabIndex={hasChildren ? 0 : -1}
        >
          <svg viewBox="0 0 12 12" className={clsx("h-3 w-3 transition-transform duration-150", collapsed ? "-rotate-90" : "")}>
            <path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        {/* 状态：comfort 是勾选圈，compact 是细环 / 完成态实心绿点 */}
        {compact ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleDone(id);
            }}
            className={clsx(
              "mt-[5px] flex h-[10px] w-[10px] shrink-0 items-center justify-center rounded-full border transition-colors",
              done ? "border-check bg-check" : "border-lineStrong bg-card hover:border-check"
            )}
            title={done ? "取消完成" : "标记完成"}
          />
        ) : (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleDone(id);
            }}
            className={clsx(
              "mt-[3px] flex h-[15px] w-[15px] shrink-0 items-center justify-center rounded-full border transition-colors",
              done ? "border-check bg-check text-white" : "border-lineStrong text-transparent hover:border-check"
            )}
            title={done ? "取消完成" : "标记完成"}
          >
            <svg viewBox="0 0 12 12" className="h-2.5 w-2.5">
              <path d="M2.5 6.5l2 2 4.5-4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}

        {/* 文本区：两种密度都允许换行，长文本不会溢出节点 */}
        <div className="min-w-0 flex-1">
          {isEditing ? (
            <AutoText
              value={draft}
              onChange={setDraft}
              onSubmit={commit}
              onCancel={() => startEditing(null)}
              onSibling={onSibling}
              onChild={onChild}
              onOutdent={onOutdent}
              placeholder="写点什么…"
              className={clsx(
                compact ? "text-[12px] leading-[17px]" : "text-[13px] leading-[18px]",
                isGoal && (compact ? "font-serif text-[13.5px] font-medium" : "font-serif text-[15px]"),
                isBranch && (compact ? "text-[12.5px] font-medium" : "font-medium text-[13.5px]")
              )}
            />
          ) : (
            <div
              className={clsx(
                "whitespace-pre-wrap break-words",
                compact ? "text-[12px] leading-[17px]" : "leading-[18px]",
                isGoal && (compact
                  ? "font-serif text-[13.5px] font-medium tracking-[-0.01em]"
                  : "font-serif text-[15px] font-medium tracking-[-0.01em]"),
                isBranch && (compact ? "text-[12.5px] font-medium" : "text-[13.5px] font-medium"),
                !isGoal && !isBranch && !compact && "text-[13px]",
                done ? "text-muted line-through decoration-lineStrong" : "text-ink"
              )}
            >
              {masked ? (
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); askUnlock(board, id); }}
                  className="flex items-center gap-1.5 text-muted"
                  title="输入 PIN 解锁"
                >
                  <svg viewBox="0 0 12 12" className="h-3 w-3"><path d="M3 5V4a3 3 0 0 1 6 0v1M2.5 5h7v5h-7z" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" /></svg>
                  ••••••••
                </button>
              ) : display}
            </div>
          )}

          {collapsed && hasChildren && !isEditing && !compact && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleCollapse(id);
              }}
              className="mt-1 text-2xs text-muted hover:text-ink"
            >
              展开子节点
            </button>
          )}
        </div>

        {/* 折叠分支：行尾一枚计数 chip */}
        {collapsed && hasChildren && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleCollapse(id);
            }}
            className={clsx(
              "shrink-0 rounded-full border tabular-nums transition-colors",
              compact
                ? "mt-[2px] border-line bg-canvas px-1.5 py-[1px] text-[10px] leading-[14px] text-muted hover:border-lineStrong hover:text-ink"
                : "mt-[1px] border-line px-1.5 py-[1px] text-2xs text-muted hover:text-ink"
            )}
            title={`展开 ${childCount} 个子节点`}
          >
            {childCount}
          </button>
        )}
      </div>

      {/* 悬浮操作区：加子节点 / 删除 / 锁 / 火焰 */}
      <div
        className={clsx(
          "absolute -right-[1px] top-1/2 flex -translate-y-1/2 translate-x-full items-center gap-1 pl-1.5 transition-opacity duration-150",
          isSelected ? "opacity-100" : "opacity-0 group-hover:opacity-100"
        )}
        onClick={(e) => e.stopPropagation()}
      >
        {!hasChildren && id !== rootId && !masked && (
          <FlameButton nodeId={id} text={label} compact={compact} />
        )}
        {id !== rootId && (
          <button
            type="button"
            onClick={() => toggleCardLock(board, id)}
            className={clsx(
              "flex items-center justify-center rounded border bg-card shadow-card transition-colors",
              compact ? "h-5 w-5" : "h-6 w-6",
              masked ? "border-warm/30 text-warm" : "border-line text-muted hover:border-lineStrong hover:text-ink"
            )}
            title={masked ? "解除 PIN 锁" : "用 PIN 锁住这张卡"}
          >
            <svg viewBox="0 0 12 12" className="h-3 w-3">
              <path d="M3 5V4a3 3 0 0 1 6 0v1M2.5 5h7v5h-7z" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
            </svg>
          </button>
        )}
        <button
          type="button"
          onClick={() => addChildTo(id)}
          className={clsx(
            "flex items-center justify-center rounded border border-line bg-card text-muted shadow-card hover:border-lineStrong hover:text-ink",
            compact ? "h-5 w-5" : "h-6 w-6"
          )}
          title="加子节点（Ctrl/⌘ + Enter，编辑时按 Tab）"
        >
          <svg viewBox="0 0 12 12" className="h-3 w-3">
            <path d="M6 2.5v7M2.5 6h7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
        {id !== rootId && (
          <button
            type="button"
            onClick={() => remove(id)}
            className={clsx(
              "flex items-center justify-center rounded border border-line bg-card text-muted shadow-card hover:border-warm hover:text-warm",
              compact ? "h-5 w-5" : "h-6 w-6"
            )}
            title="删除节点（Delete）"
          >
            <svg viewBox="0 0 12 12" className="h-3 w-3">
              <path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>
    </>
  );

  return (
    <div
      style={{ width }}
      className={clsx(
        "group relative flex items-start transition-[background-color,box-shadow,border-color] duration-150 ease-swift",
        compact
          ? "min-h-[34px] rounded-[6px] px-2.5 py-[7px]"
          : "min-h-[42px] rounded-card border bg-card px-3 py-2",
        compact && (isSelected ? "bg-ink/[0.055]" : "bg-transparent hover:bg-ink/[0.028]"),
        !compact && (isSelected ? "border-ink/15 shadow-lift" : "border-line hover:border-lineStrong hover:shadow-card"),
        done && "opacity-45"
      )}
      onClick={(e) => {
        e.stopPropagation();
        if (masked) { askUnlock(board, id); return; }
        if (m.isLocked) {
          window.dispatchEvent(new CustomEvent("px:toast", { detail: "这张卡已加密，先永久解锁再编辑" }));
          return;
        }
        if (isSelected && !isEditing) startEditing(id);
        else select(id);
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        if (masked) askUnlock(board, id);
        else if (!m.isLocked) startEditing(id);
      }}
    >
      {body}
    </div>
  );
}

export const TreeNodeCard = memo(TreeNodeCardInner);
