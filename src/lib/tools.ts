// MCP 工具定义（给 AI 用的“手”）
// 每个工具对应一颗纯函数操作，输入用 JSON Schema 描述。
import type { TreeState } from "./tree";

export interface McpTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  // 执行后给 AI 的摘要（可选）
  summary?: (state: TreeState, args: any) => string;
}

const nodeIdProp = {
  nodeId: { type: "string", description: "目标节点的 id（用 read_plan 查看）" },
};

export const MCP_TOOLS: Record<string, McpTool> = {
  read_plan: {
    name: "read_plan",
    description: "读取当前计划板的完整树（目标→分支→任务），返回 Markdown 大纲和节点 id。改动前先调用它。",
    inputSchema: { type: "object", properties: {} },
  },
  add_branch: {
    name: "add_branch",
    description: "在目标下新增一个分支（二级节点）。parentId 不填则挂在根节点（目标）下。",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string", description: "分支标题" },
        parentId: { type: "string", description: "父节点 id，默认根节点" },
      },
      required: ["text"],
    },
    summary: (_s, a) => `已新增分支：${a.text}`,
  },
  add_task: {
    name: "add_task",
    description: "在某个分支下新增一个任务（叶子节点）。parentId 必填。",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string", description: "任务内容" },
        parentId: { type: "string", description: "所属分支的节点 id" },
        done: { type: "boolean", description: "是否直接标记为已完成，默认 false" },
      },
      required: ["text", "parentId"],
    },
    summary: (_s, a) => `已新增任务：${a.text}`,
  },
  complete_task: {
    name: "complete_task",
    description: "把任务标记为已完成。",
    inputSchema: { type: "object", properties: nodeIdProp, required: ["nodeId"] },
    summary: () => "已勾选完成",
  },
  uncomplete_task: {
    name: "uncomplete_task",
    description: "把已完成的任务改回未完成。",
    inputSchema: { type: "object", properties: nodeIdProp, required: ["nodeId"] },
    summary: () => "已取消完成",
  },
  rename_node: {
    name: "rename_node",
    description: "修改任意节点（目标/分支/任务）的文字。",
    inputSchema: {
      type: "object",
      properties: { nodeId: { type: "string" }, text: { type: "string" } },
      required: ["nodeId", "text"],
    },
    summary: (_s, a) => `已改文字：${a.text}`,
  },
  move_node: {
    name: "move_node",
    description: "把节点移动到另一个父节点下（含整棵子树）。不能移到自己或自己的子孙下。",
    inputSchema: {
      type: "object",
      properties: {
        nodeId: { type: "string", description: "要移动的节点" },
        newParentId: { type: "string", description: "新的父节点" },
      },
      required: ["nodeId", "newParentId"],
    },
    summary: () => "已移动节点",
  },
  delete_node: {
    name: "delete_node",
    description: "删除节点及其所有子节点。不能删根节点（目标）。",
    inputSchema: { type: "object", properties: nodeIdProp, required: ["nodeId"] },
    summary: () => "已删除节点",
  },
  paste_plan: {
    name: "paste_plan",
    description:
      "把一整段笔记或计划文本解析成计划树并替换当前计划。支持 Markdown 标题、复选框、缩进、序号、项目符号。适合“帮我把这个变成计划”的场景。",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string", description: "原始笔记或计划文本" },
        mode: { type: "string", enum: ["replace", "merge"], description: "replace 替换全部，merge 作为新分支并入，默认 replace" },
      },
      required: ["text"],
    },
    summary: () => "已从文本生成计划树",
  },
  clear_done: {
    name: "clear_done",
    description: "删除所有已完成的叶子任务（保留分支和未完成项）。用于收尾清理。",
    inputSchema: { type: "object", properties: {} },
    summary: () => "已清理完成的任务",
  },
  undo_last_ai_change: {
    name: "undo_last_ai_change",
    description:
      "撤销 AI 最近一次对这块板的改动，恢复改动前的完整计划。改错了或想反悔时用；不撤销人工改动。",
    inputSchema: { type: "object", properties: {} },
    summary: () => "已撤销 AI 最近一次改动",
  },
};
