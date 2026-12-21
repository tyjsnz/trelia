"use client";

import { useEffect } from "react";
import { useTreeStore } from "@/store/useTreeStore";
import { useFlameStore } from "@/store/useFlameStore";
import { useLockStore } from "@/store/useLockStore";
import { branchOf } from "@/lib/flames";
import { currentBoardId } from "@/lib/currentBoard";

/** 判断事件是否发生在可编辑元素里 */
function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || el.isContentEditable;
}

/**
 * 全局快捷键（Mac 用 ⌘，Win/Linux 用 Ctrl，两者都识别）。
 * 编辑态的 Tab/Enter/⌘⏎ 由卡片内的 AutoText 处理，这里统一 return，避免重复触发。
 */
export function useHotkeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useTreeStore.getState();
      const mod = e.metaKey || e.ctrlKey;
      const id = s.selectedId;

      // ---- 命令面板：⌘K / Ctrl+K（输入框内也允许，方便随时唤起）----
      if (mod && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("px:palette"));
        return;
      }

      // ---- Super Focus：⌘⇧F / Ctrl+Shift+F ----
      if (mod && e.shiftKey && (e.key === "f" || e.key === "F")) {
        e.preventDefault();
        s.setFocus(s.focusId ? null : s.selectedId);
        return;
      }

      // ---- 视图切换：⌘1~5 / Ctrl+1~5 ----
      if (mod && !e.shiftKey && ["1", "2", "3", "4", "5"].includes(e.key)) {
        e.preventDefault();
        s.setView(({
          "1": "tree", "2": "list", "3": "board", "4": "today", "5": "inbox",
        } as const)[e.key as "1" | "2" | "3" | "4" | "5"]);
        return;
      }
      // ---- ⌘⇧K / Ctrl+Shift+K：快速收集到 Inbox ----
      if (mod && e.shiftKey && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("px:inbox-quick"));
        return;
      }

      // ---- 粘贴导入：⌘V / Ctrl+V 在画布空白处（非输入框）直接打开 ----
      if (mod && (e.key === "v" || e.key === "V") && !isTypingTarget(e.target) && !isTypingTarget(document.activeElement)) {
        // 不拦截真正的粘贴（浏览器会派发 paste 事件），这里只打开面板
        window.dispatchEvent(new CustomEvent("px:paste"));
        return;
      }

      // ---- Esc：退编辑 → 退聚焦 → 取消选中 ----
      if (e.key === "Escape") {
        if (s.editingId) {
          e.preventDefault();
          s.startEditing(null);
        } else if (s.focusId) {
          e.preventDefault();
          s.setFocus(null);
        } else if (s.selectedId) {
          e.preventDefault();
          s.select(null);
        }
        return;
      }

      // 编辑态交给卡片内 AutoText（能拿到草稿，且可避免 blur 覆盖新编辑态）
      if (isTypingTarget(e.target)) return;

      // Today / Inbox 是个人页，树不在视野里：别让 Enter/Tab/Delete 悄悄改动看不见的节点
      if (s.view === "today" || s.view === "inbox") return;

      if (!id) {
        if (e.key === "Enter" && !mod) {
          e.preventDefault();
          s.addChildTo(s.tree.rootId);
        }
        return;
      }

      // ---- Ctrl/⌘ + Enter：新建子节点 ----
      if (mod && e.key === "Enter") {
        e.preventDefault();
        s.addChildTo(id);
        return;
      }

      if (mod) return; // 其余组合键交还浏览器（Ctrl+C / 刷新等）

      switch (e.key) {
        case "Enter":
          // 大纲手感：回车新建同级节点并直接开始输入
          e.preventDefault();
          s.addSiblingAfter(id);
          break;
        case "F2":
          e.preventDefault();
          if (useLockStore.getState().isLocked(currentBoardId(), id)) {
            window.dispatchEvent(new CustomEvent("px:toast", { detail: "这张卡已加密，先永久解锁再编辑" }));
          } else {
            s.startEditing(id);
          }
          break;
        case "f":
        case "F":
          // 点火：把选中的步骤放进 Today（只给叶子步骤）
          e.preventDefault();
          {
            const n = s.tree.nodes[id];
            const board = currentBoardId();
            if (n && n.parentId !== null && (n.childIds?.length ?? 0) === 0) {
              const r = useFlameStore.getState().toggle({
                boardId: board, nodeId: id, text: n.text, branch: branchOf(s.tree, id),
              });
              window.dispatchEvent(new CustomEvent("px:toast", {
                detail: r === "added" ? "已加入 Today · 只有你能看见"
                  : r === "removed" ? "已移出 Today"
                  : r === "full" ? "今天最多 3 件事，先关掉一件再点" : "",
              }));
            } else {
              window.dispatchEvent(new CustomEvent("px:toast", { detail: "只有步骤能点火，目标与分支用来领航" }));
            }
          }
          break;
        case "Tab":
          e.preventDefault();
          if (e.shiftKey) s.outdent(id);
          else s.indent(id);
          break;
        case " ":
        case "Spacebar":
          e.preventDefault();
          s.toggleDone(id);
          break;
        case "Delete":
        case "Backspace":
          e.preventDefault();
          s.remove(id);
          break;
        case "ArrowUp":
        case "ArrowDown":
        case "ArrowLeft":
        case "ArrowRight": {
          e.preventDefault();
          const nodes = Object.values(s.tree.nodes).filter((n) => n.parentId !== null);
          if (nodes.length === 0) break;
          const cur = nodes.findIndex((n) => n.id === id);
          if (cur < 0) break;
          if (e.key === "ArrowUp" && cur > 0) s.select(nodes[cur - 1].id);
          if (e.key === "ArrowDown" && cur < nodes.length - 1) s.select(nodes[cur + 1].id);
          if (e.key === "ArrowLeft") {
            const p = s.tree.nodes[id]?.parentId;
            if (p && p !== s.tree.rootId) s.select(p);
          }
          if (e.key === "ArrowRight") {
            const kids = Object.values(s.tree.nodes).filter((n) => n.parentId === id);
            if (kids.length > 0) s.select(kids[0].id);
          }
          break;
        }
        default:
          break;
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
