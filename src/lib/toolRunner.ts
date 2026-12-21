// 把 MCP 工具调用映射到 tree.ts 的纯函数
// 所有改动都返回新 TreeState，不碰 React / DOM，方便测试。
import type { TreeState, NodeId } from "./tree";
import {
  addChild,
  updateText,
  toggleDone,
  deleteNode,
  moveNode,
} from "./tree";
import { parseToTree, mergeIntoTree } from "./parse";

// 在树里按 id 找节点（read_plan 也要用）
export function findNode(state: TreeState, id: NodeId) {
  return state.nodes[id] ?? null;
}

// 给大纲加 id 标注，AI 才能拿到 nodeId
export function toOutlineWithIds(state: TreeState, id: NodeId = state.rootId, depth = 0): string {
  const node = state.nodes[id];
  if (!node) return "";
  const indent = depth === 0 ? "" : "  ".repeat(depth) + "- ";
  const mark = node.done ? "[x] " : "";
  const head = depth === 0 ? `# ${mark}${node.text}` : `${indent}${mark}${node.text}`;
  const line = `${head}  \`${node.id}\``;
  const kids = node.childIds.flatMap((cid) => {
    const s = toOutlineWithIds(state, cid, depth + 1);
    return s ? [s] : [];
  });
  return [line, ...kids].join("\n");
}

// 收集所有已完成的叶子任务
export function doneLeafIds(state: TreeState): NodeId[] {
  return Object.values(state.nodes)
    .filter((n) => n.done && n.childIds.length === 0 && n.parentId !== null)
    .map((n) => n.id);
}

export function applyToolCall(state: TreeState, name: string, args: Record<string, any>): TreeState {
  switch (name) {
    case "read_plan":
      return state; // 只读，不改

    case "add_branch": {
      const text = String(args.text ?? "").trim();
      if (!text) return state;
      const parentId: NodeId = args.parentId && state.nodes[args.parentId] ? args.parentId : state.rootId;
      return addChild(state, parentId, text).state;
    }

    case "add_task": {
      const text = String(args.text ?? "").trim();
      const parentId = args.parentId as NodeId;
      if (!text || !parentId || !state.nodes[parentId]) return state;
      const r = addChild(state, parentId, text);
      return args.done ? toggleDone(r.state, r.id) : r.state;
    }

    case "complete_task":
    case "uncomplete_task": {
      const id = args.nodeId as NodeId;
      if (!id || !state.nodes[id]) return state;
      const node = state.nodes[id];
      // 已经是目标状态就别动，避免“没变化”也算一次改动
      if (name === "complete_task" ? node.done : !node.done) return state;
      return toggleDone(state, id);
    }

    case "rename_node": {
      const id = args.nodeId as NodeId;
      const text = String(args.text ?? "").trim();
      if (!id || !state.nodes[id] || !text) return state;
      return updateText(state, id, text);
    }

    case "move_node": {
      const id = args.nodeId as NodeId;
      const newParentId = args.newParentId as NodeId;
      if (!id || !newParentId || !state.nodes[id] || !state.nodes[newParentId]) return state;
      return moveNode(state, id, newParentId);
    }

    case "delete_node": {
      const id = args.nodeId as NodeId;
      if (!id || !state.nodes[id]) return state;
      return deleteNode(state, id);
    }

    case "paste_plan": {
      const text = String(args.text ?? "").trim();
      if (!text) return state;
      const parsed = parseToTree(text);
      if (parsed.count === 0) return state;
      if (args.mode === "merge") {
        // 作为新分支并入：深拷贝解析结果挂到根下（原实现会跨树引用 id）
        return mergeIntoTree(state, parsed.state);
      }
      return parsed.state;
    }

    case "clear_done": {
      let s = state;
      for (const id of doneLeafIds(s)) {
        s = deleteNode(s, id);
      }
      return s;
    }

    default:
      return state;
  }
}
