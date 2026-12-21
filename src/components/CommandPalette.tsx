"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { useTreeStore } from "@/store/useTreeStore";
import { useModLabel, modEnter, modShift, modKey } from "@/lib/platform";

type Cmd = { id: string; label: string; hint?: string; run: () => void | Promise<void>; group: string };

export function CommandPalette({
  open,
  onClose,
  boardId = "default",
}: {
  open: boolean;
  onClose: () => void;
  boardId?: string;
}) {
  const [q, setQ] = useState("");
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const store = useTreeStore();
  const mod = useModLabel();

  const cmds = useMemo<Cmd[]>(() => {
    const s = store;
    const list: Cmd[] = [
      {
        id: "new-sibling",
        label: "新建同级节点",
        hint: "Enter",
        group: "编辑",
        run: () => {
          if (s.selectedId) s.addSiblingAfter(s.selectedId);
        },
      },
      {
        id: "new-child",
        label: "新建子节点",
        hint: modEnter(mod),
        group: "编辑",
        run: () => {
          const id = s.selectedId ?? s.tree.rootId;
          s.addChildTo(id);
        },
      },
      {
        id: "edit",
        label: "编辑当前节点",
        hint: "Enter",
        group: "编辑",
        run: async () => {
          if (s.selectedId) {
            const { useLockStore } = await import("@/store/useLockStore");
            const { currentBoardId } = await import("@/lib/currentBoard");
            if (useLockStore.getState().isLocked(currentBoardId(), s.selectedId)) {
              window.dispatchEvent(new CustomEvent("px:toast", { detail: "这张卡已加密，先永久解锁再编辑" }));
              return;
            }
            s.startEditing(s.selectedId);
          }
        },
      },
      {
        id: "done",
        label: "切换完成状态",
        hint: "Space",
        group: "编辑",
        run: () => {
          if (s.selectedId) s.toggleDone(s.selectedId);
        },
      },
      {
        id: "delete",
        label: "删除当前节点",
        hint: "Delete",
        group: "编辑",
        run: () => {
          if (s.selectedId) s.remove(s.selectedId);
        },
      },
      {
        id: "focus",
        label: s.focusId ? "退出 Super Focus" : "Super Focus 聚焦此分支",
        hint: modShift(mod, "F"),
        group: "视图",
        run: () => s.setFocus(s.focusId ? null : s.selectedId),
      },
      { id: "v-tree", label: "切到 Tree 视图", hint: modKey(mod, "1"), group: "视图", run: () => s.setView("tree") },
      { id: "v-list", label: "切到 List 视图", hint: modKey(mod, "2"), group: "视图", run: () => s.setView("list") },
      { id: "v-board", label: "切到 Board 视图", hint: modKey(mod, "3"), group: "视图", run: () => s.setView("board") },
      { id: "v-today", label: "切到 Today（我的火焰）", hint: modKey(mod, "4"), group: "视图", run: () => s.setView("today") },
      { id: "v-inbox", label: "切到 Inbox（倒空脑子）", hint: modKey(mod, "5"), group: "视图", run: () => s.setView("inbox") },
      {
        id: "quick-capture",
        label: "快速收集到 Inbox…",
        hint: modShift(mod, "K"),
        group: "视图",
        run: () => window.dispatchEvent(new CustomEvent("px:inbox-quick")),
      },
      {
        id: "flame",
        label: "给当前步骤点火 / 熄焰（加入 Today）",
        hint: "F",
        group: "Today",
        run: async () => {
          if (!s.selectedId) return;
          const { useFlameStore } = await import("@/store/useFlameStore");
          const { branchOf } = await import("@/lib/flames");
          const { currentBoardId } = await import("@/lib/currentBoard");
          const n = s.tree.nodes[s.selectedId];
          if (!n || n.parentId === null || (n.childIds?.length ?? 0) > 0) {
            window.dispatchEvent(new CustomEvent("px:toast", { detail: "只有步骤能点火" }));
            return;
          }
          const r = useFlameStore.getState().toggle({
            boardId: currentBoardId(), nodeId: n.id, text: n.text, branch: branchOf(s.tree, n.id),
          });
          window.dispatchEvent(new CustomEvent("px:toast", {
            detail: r === "added" ? "已加入 Today" : r === "removed" ? "已移出 Today" : r === "full" ? "今天最多 3 件事" : "",
          }));
        },
      },
      {
        id: "density",
        label: s.density === "compact" ? "切到 Card 卡片样式" : "切到 Compact 大纲样式（可换行）",
        group: "视图",
        run: () => s.setDensity(s.density === "compact" ? "comfort" : "compact"),
      },
      {
        id: "paste",
        label: "粘贴笔记或 AI 回答…",
        hint: modKey(mod, "V"),
        group: "视图",
        run: () => window.dispatchEvent(new CustomEvent("px:paste")),
      },
      {
        id: "lock-card",
        label: "用 PIN 锁住 / 解锁当前卡片",
        group: "维护",
        run: async () => {
          if (!s.selectedId) return;
          const { toggleCardLock } = await import("@/lib/lockUI");
          const { currentBoardId } = await import("@/lib/currentBoard");
          toggleCardLock(currentBoardId(), s.selectedId);
        },
      },
      {
        id: "activity",
        label: "查看活动历史（谁改了什么）",
        group: "维护",
        run: () => window.dispatchEvent(new CustomEvent("px:activity")),
      },
      {
        id: "undo-ai",
        label: "撤销 AI 最近一次改动",
        group: "维护",
        run: async () => {
          await fetch(`/api/mcp?board=${boardId}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              jsonrpc: "2.0", id: 1, method: "tools/call",
              params: { name: "undo_last_ai_change", arguments: {} },
            }),
          });
          const r = await fetch(`/api/board?board=${boardId}`);
          const d = await r.json();
          if (d?.tree) useTreeStore.setState({ tree: d.tree });
        },
      },
      {
        id: "clean",
        label: "清理所有已完成节点",
        group: "维护",
        run: () => {
          const dels = Object.values(s.tree.nodes).filter((n) => n.parentId !== null && n.done);
          dels.forEach((n) => s.remove(n.id));
        },
      },
    ];
    if (q.trim()) {
      const k = q.trim().toLowerCase();
      return list.filter((c) => (c.label + c.group).toLowerCase().includes(k));
    }
    return list;
  }, [store, q, onClose, mod, boardId]);

  useEffect(() => {
    if (open) {
      setQ("");
      setCursor(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    setCursor((c) => Math.min(c, Math.max(0, cmds.length - 1)));
  }, [cmds.length]);

  if (!open) return null;

  const groups = Array.from(new Set(cmds.map((c) => c.group)));

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[16vh]">
      <div className="absolute inset-0 bg-ink/20 backdrop-blur-[2px]" onClick={onClose} />
      <div className="px-pop relative w-[440px] max-w-[92vw] overflow-hidden rounded-[10px] border border-line bg-card shadow-panel">
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setCursor((c) => Math.min(c + 1, cmds.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setCursor((c) => Math.max(c - 1, 0));
            } else if (e.key === "Enter") {
              e.preventDefault();
              cmds[cursor]?.run();
              onClose();
            } else if (e.key === "Escape") {
              e.preventDefault();
              onClose();
            }
          }}
          placeholder="输入命令…"
          className="w-full border-b border-line px-3.5 py-3 text-[13px] text-ink placeholder:text-muted"
        />
        <div className="max-h-[280px] overflow-y-auto py-1.5">
          {cmds.length === 0 && <div className="px-3.5 py-6 text-center text-[12px] text-muted">没有匹配的命令</div>}
          {groups.map((g) => (
            <div key={g}>
              <div className="px-3.5 pb-1 pt-2 text-[10px] uppercase tracking-[0.08em] text-muted">{g}</div>
              {cmds
                .map((c, i) => ({ c, i }))
                .filter(({ c }) => c.group === g)
                .map(({ c, i }) => (
                  <button
                    key={c.id}
                    type="button"
                    onMouseEnter={() => setCursor(i)}
                    onClick={() => {
                      c.run();
                      onClose();
                    }}
                    className={clsx(
                      "flex w-full items-center justify-between px-3.5 py-[7px] text-left text-[12.5px] transition-colors",
                      cursor === i ? "bg-canvas text-ink" : "text-soft"
                    )}
                  >
                    <span className="truncate">{c.label}</span>
                    {c.hint && <span className="ml-3 shrink-0 font-mono text-[10px] text-muted">{c.hint}</span>}
                  </button>
                ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
