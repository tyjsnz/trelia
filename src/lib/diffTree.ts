// 活动摘要：把「改动前/后两棵树」翻译成人能读的一句话
// 对应 "editors see who changed what" 与 "everything Claude changes gets highlighted on the board"
import type { TreeState, NodeId } from "./tree";

export type ChangeSource = "browser" | "mcp" | "share" | "init";

export interface ActivityEntry {
  id: string;
  at: number;
  source: ChangeSource;
  text: string;
  nodeId?: NodeId;
  kind: "add" | "remove" | "rename" | "done" | "undone" | "move" | "collapse" | "expand" | "collapse-tree";
}

function clip(s: string, n = 24): string {
  const t = s.trim();
  return t.length > n ? `${t.slice(0, n)}…` : t || "(空)";
}

/**
 * 比较两棵树，产出最多 limit 条摘要。
 * 只看「节点集合与字段」的变化，不做结构化树 diff（够用且不会误报）。
 */
export function summarizeDiff(
  before: TreeState | null,
  after: TreeState,
  source: ChangeSource,
  at = Date.now(),
  limit = 8
): ActivityEntry[] {
  const out: ActivityEntry[] = [];
  const b = before?.nodes ?? {};
  const a = after.nodes;
  let seq = 0;
  const push = (e: Omit<ActivityEntry, "id" | "at" | "source">) => {
    if (out.length >= limit) return;
    out.push({ id: `ac-${at.toString(36)}-${seq++}`, at, source, ...e });
  };

  // 根节点改名
  if (before && before.rootId === after.rootId && b[after.rootId] && a[after.rootId] && b[after.rootId].text !== a[after.rootId].text) {
    push({ kind: "rename", nodeId: after.rootId, text: `目标改名：${clip(b[after.rootId].text)} → ${clip(a[after.rootId].text)}` });
  }

  for (const id of Object.keys(a)) {
    const n = a[id];
    const o = b[id];
    if (!o) {
      if (n.parentId === null) continue;
      push({ kind: "add", nodeId: id, text: `新增「${clip(n.text)}」` });
      continue;
    }
    if (o.parentId !== n.parentId) {
      push({ kind: "move", nodeId: id, text: `移动「${clip(n.text)}」到别的分支` });
    }
    if (o.text !== n.text) {
      push({ kind: "rename", nodeId: id, text: `改名：${clip(o.text)} → ${clip(n.text)}` });
    }
    if (o.done !== n.done) {
      push({ kind: n.done ? "done" : "undone", nodeId: id, text: `${n.done ? "完成" : "取消完成"}「${clip(n.text)}」` });
    }
    if (o.collapsed !== n.collapsed) {
      push({ kind: n.collapsed ? "collapse" : "expand", nodeId: id, text: `${n.collapsed ? "折叠" : "展开"}「${clip(n.text)}」` });
    }
  }

  for (const id of Object.keys(b)) {
    if (!a[id]) {
      const o = b[id];
      const kids = o.childIds?.length ?? 0;
      push({
        kind: "remove",
        nodeId: id,
        text: kids > 0 ? `删除分支「${clip(o.text)}」及其 ${kids} 个子节点` : `删除「${clip(o.text)}」`,
      });
    }
  }

  // 完全不同的树（粘贴替换 / 分享板）：一条概括，避免刷屏
  if (before && before.rootId !== after.rootId) {
    return [{
      id: `ac-${at.toString(36)}-root`,
      at,
      source,
      kind: "collapse-tree",
      text: "整块板被替换成一份新计划",
    }];
  }
  return out;
}

/** 来源的中文标签 */
export function sourceLabel(s: ChangeSource): string {
  return s === "mcp" ? "AI" : s === "share" ? "分享" : s === "init" ? "系统" : "你";
}
