// MCP 端点：ChatGPT / Claude 通过 HTTP 连这里
// 连接限定在 ?board= 指定的一块板上（「Connect one board you own」）
// 授权：Authorization: Bearer pxk_xxx（在「权限」面板里显式批准 Read 或 Edit）
//       未带 token 走本机开发模式，权限按当前会话用户对这块板的角色降级。
import { NextRequest, NextResponse } from "next/server";
import { handleMcpBody, SERVER_INFO, MCP_PROTOCOL_VERSION } from "@/lib/mcp";
import { getBoard, updateBoard, undoLastAiChange, safeBoardId } from "@/lib/boardStore";
import { userFromRequest, canRead, canEdit, scopeFromToken } from "@/lib/identity";
import { REQUIRE_LOGIN } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function boardId(req: NextRequest) {
  return safeBoardId(req.nextUrl.searchParams.get("board"));
}

function bearer(req: NextRequest): string | null {
  const h = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(.+)$/i.exec(h.trim());
  return m ? m[1].trim() : null;
}

function scopeFor(req: NextRequest, id: string): "read" | "edit" | "none" {
  const token = bearer(req);
  const explicit = scopeFromToken(token, id);
  if (explicit !== null) return explicit === "none" ? "none" : explicit;
  const user = userFromRequest(req);
  if (!canRead(id, user)) return "none";
  // 团队模式：编辑必须走「权限 → AI connections」显式批准的 Bearer token，
  // 不能因为某个人登录了就顺带获得整块板的写权限。
  if (REQUIRE_LOGIN) return "read";
  return canEdit(id, user) ? "edit" : "read";
}

function deps(id: string, scope: "read" | "edit") {
  return {
    getTree: () => getBoard(id)?.tree ?? { rootId: "", nodes: {} },
    setTree: (t: any) => {
      if (scope === "edit") updateBoard(t, "mcp", id);
    },
    undo: () => (scope === "edit" ? undoLastAiChange(id) !== null : false),
    boardId: id,
    scope,
  };
}

export async function POST(req: NextRequest) {
  const id = boardId(req);
  const scope = scopeFor(req, id);
  if (scope === "none") {
    return NextResponse.json(
      { jsonrpc: "2.0", id: null, error: { code: -32001, message: "连接未授权或已被撤销" } },
      { status: 401 }
    );
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } },
      { status: 400 }
    );
  }
  const result = await handleMcpBody(body, deps(id, scope));
  return NextResponse.json(result);
}

export async function GET(req: NextRequest) {
  const id = boardId(req);
  const scope = scopeFor(req, id);
  return NextResponse.json({
    name: SERVER_INFO.name,
    version: SERVER_INFO.version,
    protocolVersion: MCP_PROTOCOL_VERSION,
    endpoint: `/api/mcp?board=${id}`,
    board: id,
    scope,
    hint: "POST JSON-RPC 2.0。先用 initialize，再 tools/list、tools/call。编辑需在权限面板显式批准并带上 Bearer token。",
  });
}
