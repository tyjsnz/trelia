// 计划树的核心数据模型与纯函数操作
// Trelia 的本质：一棵「目标 -> 分支 -> 任务」的树，节点可折叠、可跨分支移动。
import { nanoid } from "nanoid";

export type NodeId = string;

export interface TreeNode {
  id: NodeId;
  text: string;
  parentId: NodeId | null;
  childIds: NodeId[];
  collapsed: boolean;
  done: boolean;
  // 视觉：层级深度（由布局计算，不持久化也可）
  note?: string;
}

export interface TreeState {
  rootId: NodeId;
  nodes: Record<NodeId, TreeNode>;
}

// ---- 构造 ----
export function createNode(text: string, parentId: NodeId | null = null): TreeNode {
  return {
    id: nanoid(8),
    text,
    parentId,
    childIds: [],
    collapsed: false,
    done: false,
  };
}

export function createTree(rootText: string): TreeState {
  const root = createNode(rootText, null);
  return { rootId: root.id, nodes: { [root.id]: root } };
}

// ---- 读取辅助 ----
export function getChildren(state: TreeState, id: NodeId): TreeNode[] {
  const node = state.nodes[id];
  if (!node) return [];
  return node.childIds.map((cid) => state.nodes[cid]).filter(Boolean);
}

export function getSiblings(state: TreeState, id: NodeId): TreeNode[] {
  const node = state.nodes[id];
  if (!node || !node.parentId) return [];
  return getChildren(state, node.parentId);
}

// 深度（root = 0）
export function getDepth(state: TreeState, id: NodeId): number {
  let d = 0;
  let cur = state.nodes[id];
  while (cur && cur.parentId) {
    d++;
    cur = state.nodes[cur.parentId];
  }
  return d;
}

// ---- 变更操作（全部返回新 state，保持不可变）----

// 添加子节点（Tab）：在 parent 下新增一个子分支，返回新节点 id
export function addChild(state: TreeState, parentId: NodeId, text = ""): { state: TreeState; id: NodeId } {
  const nodes = { ...state.nodes };
  const child = createNode(text, parentId);
  nodes[child.id] = child;
  const parent = { ...nodes[parentId] };
  parent.childIds = [...parent.childIds, child.id];
  parent.collapsed = false;
  nodes[parentId] = parent;
  return { state: { ...state, nodes }, id: child.id };
}

// 添加同级节点（Enter）：在 refId 之后插入一个兄弟
export function addSibling(state: TreeState, refId: NodeId, text = ""): { state: TreeState; id: NodeId } {
  const ref = state.nodes[refId];
  if (!ref || !ref.parentId) {
    // 若对 root 按 Enter，退化为加子节点
    return addChild(state, refId, text);
  }
  const nodes = { ...state.nodes };
  const sib = createNode(text, ref.parentId);
  nodes[sib.id] = sib;
  const parent = { ...nodes[ref.parentId!] };
  const idx = parent.childIds.indexOf(refId);
  parent.childIds = [...parent.childIds.slice(0, idx + 1), sib.id, ...parent.childIds.slice(idx + 1)];
  nodes[parent.id] = parent;
  return { state: { ...state, nodes }, id: sib.id };
}

// 更新文本
export function updateText(state: TreeState, id: NodeId, text: string): TreeState {
  if (!state.nodes[id]) return state;
  return { ...state, nodes: { ...state.nodes, [id]: { ...state.nodes[id], text } } };
}

// 切换折叠
export function toggleCollapsed(state: TreeState, id: NodeId): TreeState {
  const node = state.nodes[id];
  if (!node) return state;
  return { ...state, nodes: { ...state.nodes, [id]: { ...node, collapsed: !node.collapsed } } };
}

// 切换完成
export function toggleDone(state: TreeState, id: NodeId): TreeState {
  const node = state.nodes[id];
  if (!node) return state;
  return { ...state, nodes: { ...state.nodes, [id]: { ...node, done: !node.done } } };
}

// 删除节点（含子树）
export function deleteNode(state: TreeState, id: NodeId): TreeState {
  const node = state.nodes[id];
  if (!node || node.parentId === null) return state; // 不许删 root
  const nodes = { ...state.nodes };
  const collect = (nid: NodeId) => {
    nodes[nid].childIds.forEach(collect);
    delete nodes[nid];
  };
  collect(id);
  const parent = { ...nodes[node.parentId!] };
  parent.childIds = parent.childIds.filter((c) => c !== id);
  nodes[parent.id] = parent;
  return { ...state, nodes };
}

// 缩进：把节点变成它上一个兄弟的最后一个子节点
export function indent(state: TreeState, id: NodeId): TreeState {
  const node = state.nodes[id];
  if (!node || !node.parentId) return state;
  const siblings = getChildren(state, node.parentId);
  const idx = siblings.findIndex((s) => s.id === id);
  if (idx <= 0) return state; // 没有上一个兄弟，无法缩进
  const newParent = siblings[idx - 1];
  const nodes = { ...state.nodes };
  // 从旧父移除
  const oldParent = { ...nodes[node.parentId!] };
  oldParent.childIds = oldParent.childIds.filter((c) => c !== id);
  nodes[oldParent.id] = oldParent;
  // 挂到新父末尾
  const parent = { ...nodes[newParent.id] };
  parent.childIds = [...parent.childIds, id];
  parent.collapsed = false;
  nodes[parent.id] = parent;
  nodes[id] = { ...node, parentId: newParent.id };
  return { ...state, nodes };
}

// 反缩进：把节点变成它父节点的下一个兄弟
export function outdent(state: TreeState, id: NodeId): TreeState {
  const node = state.nodes[id];
  if (!node || !node.parentId) return state;
  const parent = state.nodes[node.parentId];
  if (!parent || !parent.parentId) return state; // 父是 root，不能再反缩进
  const nodes = { ...state.nodes };
  // 从父移除
  const p = { ...nodes[parent.id] };
  p.childIds = p.childIds.filter((c) => c !== id);
  nodes[p.id] = p;
  // 插到祖父的 children 中、parent 之后
  const gp = { ...nodes[parent.parentId!] };
  const idx = gp.childIds.indexOf(parent.id);
  gp.childIds = [...gp.childIds.slice(0, idx + 1), id, ...gp.childIds.slice(idx + 1)];
  nodes[gp.id] = gp;
  nodes[id] = { ...node, parentId: gp.id };
  return { ...state, nodes };
}

// 移动节点到新的父节点下（拖拽用）
export function moveNode(state: TreeState, id: NodeId, newParentId: NodeId): TreeState {
  if (id === newParentId) return state;
  // 不能拖到自己的子孙下
  let cur = state.nodes[newParentId];
  while (cur && cur.parentId) {
    if (cur.parentId === id) return state;
    cur = state.nodes[cur.parentId];
  }
  const node = state.nodes[id];
  if (!node || !node.parentId) return state;
  const nodes = { ...state.nodes };
  const oldParent = { ...nodes[node.parentId!] };
  oldParent.childIds = oldParent.childIds.filter((c) => c !== id);
  nodes[oldParent.id] = oldParent;
  const newParent = { ...nodes[newParentId] };
  newParent.childIds = [...newParent.childIds, id];
  newParent.collapsed = false;
  nodes[newParentId] = newParent;
  nodes[id] = { ...node, parentId: newParentId };
  return { ...state, nodes };
}

// 把树转成纯文本大纲（导出/复制用）
export function toOutline(state: TreeState, id: NodeId = state.rootId, depth = 0): string {
  const node = state.nodes[id];
  if (!node) return "";
  let out = depth === 0 ? `# ${node.text}\n` : "  ".repeat(depth) + "- " + node.text + "\n";
  for (const cid of node.childIds) out += toOutline(state, cid, depth + 1);
  return out;
}
