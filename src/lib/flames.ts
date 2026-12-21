// 火焰相关的纯逻辑，方便测试，不依赖 React / localStorage
import type { TreeState, NodeId } from "./tree";

export const MAX_FLAMES = 3;

/** 只有「步骤」能点火：目标是用来领航的，分支是用来分组的 */
export function isStep(state: TreeState, id: NodeId): boolean {
  const n = state.nodes[id];
  if (!n || n.parentId === null) return false;
  // 有子节点的是分支（goals lead），叶子才是能勾掉的步骤
  return (n.childIds?.length ?? 0) === 0;
}

/** 找某节点所属的一级分支名，给 Today 卡片一点上下文 */
export function branchOf(state: TreeState, id: NodeId): string {
  let cur = state.nodes[id];
  if (!cur) return "";
  // 向上走到根的直接子节点
  while (cur.parentId !== null && state.nodes[cur.parentId]?.parentId !== null) {
    cur = state.nodes[cur.parentId];
    if (!cur) return "";
  }
  return cur.parentId === null ? "" : cur.text || "";
}

/** 从当前板挑出「还没完成、还没点火」的候选步骤 */
export function suggestSteps(
  state: TreeState,
  boardId: string,
  already: Array<{ boardId: string; nodeId: string }>,
  limit = 5
): Array<{ nodeId: string; text: string; branch: string }> {
  const isFlamed = (nodeId: string) =>
    already.some((x) => x.boardId === boardId && x.nodeId === nodeId);
  return Object.values(state.nodes)
    .filter((n) => isStep(state, n.id) && !n.done && !!n.text.trim() && !isFlamed(n.id))
    .slice(0, limit)
    .map((n) => ({ nodeId: n.id, text: n.text, branch: branchOf(state, n.id) }));
}

/** 火焰文案："one to three flames" 的克制感 */
export function todayHeadline(count: number): string {
  if (count === 0) return "Pick one to three things. Not the whole list.";
  if (count === 1) return "One thing is enough to start.";
  if (count === 2) return "Two things that move today forward.";
  return "Three. That's the whole today.";
}

/** 今日收尾文案 */
export function eveningLine(closed: number): string {
  if (closed === 0) return "还没关掉任何一件。慢慢来。";
  if (closed === 1) return "今天关掉了一件。这就是今天的样子。";
  return `今天关掉了 ${closed} 件。这就是今天的样子。`;
}
