// 极简 MCP（Model Context Protocol）适配层
// 只实现 JSON-RPC 2.0 + tools/list + tools/call，够 ChatGPT / Claude 调用。
// 不依赖 @modelcontextprotocol/sdk，避免沙盒装不上依赖的问题。
import type { TreeState } from "./tree";
import { toOutline } from "./tree";
import { MCP_TOOLS } from "./tools";
import { applyToolCall, toOutlineWithIds } from "./toolRunner";

export interface JsonRpcRequest {
  jsonrpc?: string;
  id?: number | string | null;
  method?: string;
  params?: any;
}

export interface McpDeps {
  // 读取当前计划树
  getTree: () => TreeState;
  // 用新树替换（AI 改完写回）
  setTree: (t: TreeState) => void;
  // 撤销 AI 最近一次改动（"undo ChatGPT's latest change"）
  undo?: () => boolean;
  boardId?: string;
  /** 连接范围：read 只允许读，edit 才能改板（"Read is the default; Edit needs your explicit approval"） */
  scope?: "read" | "edit";
}

export const MCP_PROTOCOL_VERSION = "2024-11-05";
export const SERVER_INFO = { name: "trelia", version: "2.2.1" };

function ok(id: number | string | null, result: unknown) {
  return { jsonrpc: "2.0", id, result };
}
function err(id: number | string | null, code: number, message: string, data?: unknown) {
  return { jsonrpc: "2.0", id, error: { code, message, ...(data ? { data } : {}) } };
}

// 工具定义转成 MCP 的 tools/list 格式
function listTools(scope: "read" | "edit" = "edit") {
  const all = Object.values(MCP_TOOLS).filter((t) => scope === "edit" || t.name === "read_plan");
  return {
    tools: all.map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
    })),
  };
}

async function callTool(deps: McpDeps, name: string, args: any) {
  const tool = MCP_TOOLS[name];
  if (!tool) {
    return { content: [{ type: "text", text: `未知工具: ${name}` }], isError: true };
  }
  const readOnly = deps.scope === "read";
  if (readOnly && name !== "read_plan") {
    return {
      content: [{ type: "text", text: `连接是只读的（Read）。需要编辑请在 Trelia 的「权限 → AI 连接」里显式批准 Edit，并带上对应 Bearer token。` }],
      isError: true,
    };
  }
  const before = deps.getTree();

  if (name === "read_plan") {
    const outline = toOutlineWithIds(before);
    const head = deps.boardId ? `板 ${deps.boardId}\n` : "";
    return { content: [{ type: "text", text: head + (outline || "（空计划）") }] };
  }

  // 撤销不走纯函数：要恢复服务端保存的 AI 改动前快照
  if (name === "undo_last_ai_change") {
    const done = deps.undo?.() ?? false;
    const text = done
      ? `已撤销 AI 最近一次改动。\n\n当前计划：\n${toOutline(deps.getTree())}`
      : "没有可撤销的 AI 改动。";
    return { content: [{ type: "text", text }] };
  }

  const after = applyToolCall(before, name, args ?? {});
  if (after === before) {
    return { content: [{ type: "text", text: `未发生变化（可能参数无效）: ${name}` }] };
  }
  deps.setTree(after);
  const now = deps.getTree();
  // 回显变更摘要 + 新大纲，让 AI 知道当前状态
  const summary = tool.summary ? tool.summary(now, args ?? {}) : `已执行 ${name}`;
  return {
    content: [
      { type: "text", text: `${summary}\n\n当前计划：\n${toOutline(now)}` },
    ],
  };
}

// 处理单个 JSON-RPC 消息
export async function handleRpc(req: JsonRpcRequest, deps: McpDeps) {
  const id = req?.id ?? null;
  if (req?.jsonrpc !== "2.0" || typeof req?.method !== "string") {
    return err(id, -32600, "Invalid Request");
  }
  switch (req.method) {
    case "initialize":
      return ok(id, {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
      });
    case "notifications/initialized":
    case "initialized":
      return null; // 通知，不回
    case "ping":
      return ok(id, {});
    case "tools/list":
      return ok(id, listTools(deps.scope ?? "edit"));
    case "tools/call": {
      const name = req.params?.name;
      if (typeof name !== "string") return err(id, -32602, "缺少 tool name");
      const result = await callTool(deps, name, req.params?.arguments);
      return ok(id, result);
    }
    default:
      return err(id, -32601, `Method not found: ${req.method}`);
  }
}

// 处理 HTTP body（支持单个对象或 batch）
export async function handleMcpBody(body: unknown, deps: McpDeps) {
  if (Array.isArray(body)) {
    const out = await Promise.all(body.map((m) => handleRpc(m, deps)));
    return out.filter(Boolean);
  }
  return handleRpc(body as JsonRpcRequest, deps);
}

// 供「复制给 AI」用的说明文本
export function buildAgentPrompt(baseUrl: string, boardId = "default") {
  const endpoint = `${baseUrl}/api/mcp?board=${boardId}`;
  return [
    `你已连接 Trelia 计划板（板 ${boardId}）。MCP 端点：${endpoint}`,
    "连接范围默认 Read；要编辑需在「权限 → AI 连接」里显式批准 Edit，并在 Authorization 里带 Bearer pxk_… 。",
    "可用工具：read_plan（读当前计划）、add_branch、add_task、complete_task、uncomplete_task、",
    "rename_node、move_node、delete_node、paste_plan（整段文本→计划树）、clear_done、undo_last_ai_change。",
    "规则：先 read_plan 看现状，再动手；一次只做必要改动；用 paste_plan 处理大段计划。",
    "连接只作用于这一块板，默认可读；改错了用 undo_last_ai_change 撤销 AI 最近一次改动。",
  ].join("\n");
}
