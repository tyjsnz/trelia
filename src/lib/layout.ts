// 把树数据布局成横向树（Trelia 的树是「从左到右生长」的）
// 采用经典 Reingold-Tilford 思路的简化版：后序算出每个子树的垂直占位，再定位。
import type { TreeState, NodeId } from "./tree";

export type Density = "comfort" | "compact";

interface Metrics {
  h: number;       // 行高
  hGap: number;    // 父子水平间距
  vGap: number;    // 兄弟垂直间距
  widths: number[];// 按 depth 的卡片宽度
}

// compact 是「纸面清单/大纲行」：无边框、靠层级与留白区分，文字可换行、行高随内容撑开
// comfort 是「卡片」：白底描边、自适应高度
const METRICS: Record<Density, Metrics> = {
  comfort: { h: 42, hGap: 64, vGap: 14, widths: [268, 240, 216] },
  compact: { h: 34, hGap: 48, vGap: 6, widths: [256, 228, 208] },
};

export function metricsFor(density: Density): Metrics {
  return METRICS[density] ?? METRICS.comfort;
}

// 兼容旧引用
export const NODE_W = 232;
export const NODE_H = 42;
export const H_GAP = 64;
export const V_GAP = 14;

export function widthForDepth(depth: number, density: Density = "comfort"): number {
  const w = metricsFor(density).widths;
  return w[Math.min(depth, w.length - 1)];
}

/** 中日韩全角字符按 1.8 个西文字符宽度计 */
function widthUnits(s: string): number {
  let u = 0;
  for (const ch of s) u += /[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF\u3000-\u303F]/.test(ch) ? 1.8 : 1;
  return u;
}

/**
 * 按文本长度与卡片宽度估算 DOM 高度，两种密度都会随换行增高。
 * 卡片 DOM 用 min-height + 内容撑开，估算值用于 React Flow 的 fitView / MiniMap / 子树排布，
 * 两者必须贴得足够近，否则小地图和自动收视野会偏。
 */
export function heightForText(text: string, width: number, density: Density = "comfort"): number {
  const m = metricsFor(density);
  const compact = density === "compact";
  // 扣掉左右内边距 + 折叠三角 + 状态圈 + 图标间隙，与卡片 DOM 的实际留白对齐。
  // 宁可略保守（多估一行留白），也不能低估——低估会让兄弟节点的 DOM 互相压盖。
  const inner = Math.max(60, width - (compact ? 62 : 70));
  const perLine = Math.max(8, Math.floor(inner / 7));
  const lineH = compact ? 17 : 18;
  const pad = compact ? 7 : 8;
  // 显式换行也要算进去
  const lines = String(text ?? "").split("\n").reduce((sum, seg) => {
    return sum + Math.max(1, Math.ceil(widthUnits(seg) / perLine));
  }, 0);
  return Math.max(m.h, pad + Math.max(1, lines) * lineH + pad);
}

export interface LaidOutNode {
  id: NodeId;
  x: number;
  y: number;
  width: number;
  height: number;
  depth: number;
}

export interface LaidOutEdge {
  id: string;
  source: NodeId;
  target: NodeId;
}

export interface LayoutResult {
  nodes: LaidOutNode[];
  edges: LaidOutEdge[];
  byId: Record<NodeId, LaidOutNode>;
}

// 可见子节点：折叠时不展开后代
function visibleChildren(state: TreeState, id: NodeId): NodeId[] {
  const node = state.nodes[id];
  if (!node || node.collapsed) return [];
  return node.childIds;
}

export function layoutTree(
  state: TreeState,
  focusId: NodeId | null,
  density: Density = "comfort"
): LayoutResult {
  const out: LaidOutNode[] = [];
  const edges: LaidOutEdge[] = [];
  const byId: Record<NodeId, LaidOutNode> = {};
  const rootId = focusId && state.nodes[focusId] ? focusId : state.rootId;
  const m = metricsFor(density);

  // 每个子树占用的垂直中心偏移游标
  let cursorY = 0;
  // 每层累计 x，支持按 depth 使用不同卡片宽度
  const accX: Record<number, number> = {};

  // 返回某节点子树的「垂直中心 y」
  function place(id: NodeId, depth: number): number {
    const kids = visibleChildren(state, id);
    const w = widthForDepth(depth, density);
    const h = heightForText(state.nodes[id]?.text ?? "", w, density);
    const x = accX[depth] ?? (accX[depth] = (depth === 0 ? 0 : accX[depth - 1] + widthForDepth(depth - 1, density) + m.hGap));
    let centerY: number;

    if (kids.length === 0) {
      const y = cursorY;
      cursorY += h + m.vGap;
      centerY = y + h / 2;
    } else {
      const childCenters: number[] = [];
      for (const cid of kids) childCenters.push(place(cid, depth + 1));
      centerY = (childCenters[0] + childCenters[childCenters.length - 1]) / 2;
      const span = childCenters[childCenters.length - 1] - childCenters[0];
      if (h > span + m.vGap) cursorY += (h - span - m.vGap) / 2;
    }

    const nodeY = centerY - h / 2;
    out.push({ id, x, y: nodeY, width: w, height: h, depth });
    byId[id] = { id, x, y: nodeY, width: w, height: h, depth };
    for (const cid of kids) edges.push({ id: `${id}-${cid}`, source: id, target: cid });
    return centerY;
  }

  place(rootId, 0);
  return { nodes: out, edges, byId };
}

/**
 * 供画布使用的布局：附带每个节点的展示数据（文本/完成态/层级/密度）。
 */
export function computeLayout(
  state: TreeState,
  focusId: NodeId | null,
  density: Density = "comfort"
) {
  const laid = layoutTree(state, focusId, density);
  const nodes = laid.nodes.map((n) => {
    const node = state.nodes[n.id];
    const kids = node?.collapsed ? [] : node?.childIds ?? [];
    return {
      id: n.id,
      type: "card",
      position: { x: Math.round(n.x), y: Math.round(n.y) },
      data: {
        label: node?.text ?? "",
        done: node?.done ?? false,
        collapsed: node?.collapsed ?? false,
        hasChildren: kids.length > 0,
        depth: n.depth,
        density,
        childCount: node?.childIds.length ?? 0,
      } satisfies CardDataShape,
      draggable: true,
    };
  });
  const edges = laid.edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    type: "smoothstep" as const,
    style: { strokeWidth: density === "compact" ? 1 : 1.25, stroke: density === "compact" ? "#d8d8d0" : "#cdcdc5" },
  }));
  return { nodes, edges, byId: laid.byId };
}

interface CardDataShape {
  label: string;
  done: boolean;
  collapsed: boolean;
  hasChildren: boolean;
  depth: number;
  density: Density;
  childCount: number;
}
