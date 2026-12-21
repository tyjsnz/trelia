import { create } from "zustand";
import type { TreeState, NodeId } from "@/lib/tree";
import {
  createTree,
  addChild,
  addSibling,
  updateText,
  toggleCollapsed,
  toggleDone,
  deleteNode,
  indent,
  outdent,
  moveNode,
} from "@/lib/tree";
// 2026-12-19 补 import：importPaste 用到解析与并入，原缺导致 build 类型错误
import { parseToTree, mergeIntoTree } from "@/lib/parse";

export type ViewMode = "tree" | "list" | "board" | "today" | "inbox";
/** 地图样式：comfort 白底卡片 / compact 无边框纸面大纲行 */
export type Density = "comfort" | "compact";

interface TreeStore {
  tree: TreeState;
  selectedId: NodeId | null;
  editingId: NodeId | null;
  focusId: NodeId | null; // Super Focus：只显示这棵子树
  view: ViewMode;
  density: Density;

  // 选择/编辑
  select: (id: NodeId | null) => void;
  startEditing: (id: NodeId | null) => void;
  setFocus: (id: NodeId | null) => void;
  setView: (v: ViewMode) => void;
  setDensity: (d: Density) => void;

  // 编辑操作
  setText: (id: NodeId, text: string) => void;
  addChildTo: (id: NodeId) => NodeId | undefined;
  addSiblingAfter: (id: NodeId) => NodeId | undefined;
  toggleCollapse: (id: NodeId) => void;
  toggleDone: (id: NodeId) => void;
  remove: (id: NodeId) => void;
  indent: (id: NodeId) => void;
  outdent: (id: NodeId) => void;
  move: (id: NodeId, newParentId: NodeId) => void;

  // 粘贴导入
  importPaste: (text: string, mode: "replace" | "merge") => void;

  // 键盘入口：对当前选中节点做语义操作
  handleKey: (e: React.KeyboardEvent) => void;
}

// 种子数据：studio-site 示例，一进来就能看到“目标→分支→任务”的形状
function seedTree(): TreeState {
  let t = createTree("A studio site people love & book in 2 taps");
  const branches: Array<{ title: string; done?: boolean; children: Array<[string, boolean?]> }> = [
    {
      title: "Show the vibe",
      children: [["Shoot the studio", true], ["Describe the 3 classes"], ["Why it matters"]],
    },
    {
      title: "Make booking easy",
      children: [["Schedule on the homepage", true], ["Test booking on a phone"]],
    },
    {
      title: "Already works",
      children: [["Class booking", true], ["Pottery orders", true]],
    },
  ];
  for (const b of branches) {
    const r = addChild(t, t.rootId, b.title);
    t = r.state;
    if (b.done) t = toggleDone(t, r.id);
    for (const [text, done] of b.children) {
      const c = addChild(t, r.id, text);
      t = c.state;
      if (done) t = toggleDone(t, c.id);
    }
  }
  return t;
}

const initial = createTree("A studio site people love & book in 2 taps");

export const useTreeStore = create<TreeStore>((set, get) => {
  // 带种子数据的初始化，方便一进来就看到计划树的感觉
  const seed = seedTree();

  return {
    tree: seed,
    selectedId: seed.rootId,
    editingId: null,
    focusId: null,
    view: "tree",
    density: "comfort",

    select: (id) => set({ selectedId: id }),
    startEditing: (id) => set({ editingId: id, selectedId: id }),
    setFocus: (id) => set({ focusId: id, view: "tree" }),
    setView: (v) => set({ view: v }),
    setDensity: (d) => set({ density: d }),

    setText: (id, text) => set((s) => ({ tree: updateText(s.tree, id, text) })),

    addChildTo: (id) => {
      const s = get();
      const r = addChild(s.tree, id);
      set({ tree: r.state, editingId: r.id, selectedId: r.id });
      return r.id;
    },

    addSiblingAfter: (id) => {
      const s = get();
      const r = addSibling(s.tree, id);
      set({ tree: r.state, editingId: r.id, selectedId: r.id });
      return r.id;
    },

    importPaste: (text, mode) => {
      const s = get();
      const parsed = parseToTree(text);
      if (parsed.count === 0) return;
      if (mode === "replace") {
        set({ tree: parsed.state, selectedId: parsed.state.rootId, editingId: null, focusId: null });
        return;
      }
      // 2026-12-19 并入时新分支名直接用解析树的根标题，mergeIntoTree 缺省即取它；
      // 原写法 guessRoot(toRawLines(...)) 引用了 parse.ts 未导出的函数，运行时会 ReferenceError
      const r = mergeIntoTree(s.tree, parsed.state);
      set({ tree: r, selectedId: s.selectedId, editingId: null });
    },
    toggleCollapse: (id) => set((s) => ({ tree: toggleCollapsed(s.tree, id) })),
    toggleDone: (id) => set((s) => ({ tree: toggleDone(s.tree, id) })),
    remove: (id) =>
      set((s) => {
        // 根节点不可删，且不要把选中态清掉
        if (s.tree.nodes[id]?.parentId === null) return {};
        const parentId = s.tree.nodes[id]?.parentId ?? null;
        return { tree: deleteNode(s.tree, id), selectedId: parentId, editingId: null };
      }),
    indent: (id) => set((s) => ({ tree: indent(s.tree, id) })),
    outdent: (id) => set((s) => ({ tree: outdent(s.tree, id) })),
    move: (id, newParentId) => set((s) => ({ tree: moveNode(s.tree, id, newParentId) })),

    handleKey: (e: React.KeyboardEvent) => {
      const s = get();
      const id = s.selectedId;
      if (!id) return;

      // 编辑态：Enter/Tab 的语义不同
      if (s.editingId === id) {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          s.addSiblingAfter(id);
        } else if (e.key === "Tab" && !e.shiftKey) {
          e.preventDefault();
          s.indent(id);
        } else if (e.key === "Tab" && e.shiftKey) {
          e.preventDefault();
          s.outdent(id);
        } else if (e.key === "Escape") {
          e.preventDefault();
          set({ editingId: null });
        }
        return;
      }

      // 非编辑态（选中导航）
      switch (e.key) {
        case "Enter":
          e.preventDefault();
          set({ editingId: id });
          break;
        case "Tab":
          e.preventDefault();
          e.shiftKey ? s.outdent(id) : s.indent(id);
          break;
        case "Delete":
        case "Backspace":
          e.preventDefault();
          s.remove(id);
          break;
        case "Space":
        case " ":
          e.preventDefault();
          s.toggleDone(id);
          break;
        default:
          break;
      }
    },
  };
});
