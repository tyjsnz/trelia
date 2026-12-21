// 浏览器 <-> 服务端 计划板同步
// GET  ?board=id  拿服务端当前的树（无权限 401/403，不存在 404）
// POST ?board=id  浏览器把整棵树推上去（只读角色返回 403）
import { NextRequest, NextResponse } from "next/server";
import { getBoard, updateBoard, safeBoardId } from "@/lib/boardStore";
import { userFromRequest, canRead, canEdit } from "@/lib/identity";
import { REQUIRE_LOGIN, homeBoardId } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function boardId(req: NextRequest) {
  return safeBoardId(req.nextUrl.searchParams.get("board"));
}

export async function GET(req: NextRequest) {
  const id = boardId(req);
  const user = userFromRequest(req);
  if (REQUIRE_LOGIN && !user) {
    return NextResponse.json({ exists: false, board: id, reason: "login" }, { status: 401 });
  }
  if (!canRead(id, user)) {
    return NextResponse.json({ exists: false, board: id, reason: "private" }, { status: 403 });
  }
  // 老账号/手工清理过 .data 的兜底：自己的个人板允许惰性重建
  const ownHome = !!user && REQUIRE_LOGIN && id === homeBoardId(user.id);
  const b = getBoard(id, ownHome);
  if (!b) {
    return NextResponse.json({ exists: false, board: id }, { status: 404 });
  }
  return NextResponse.json({ exists: true, board: id, tree: b.tree, updatedAt: b.updatedAt, source: b.source });
}

export async function POST(req: NextRequest) {
  const id = boardId(req);
  const user = userFromRequest(req);
  if (REQUIRE_LOGIN && !user) {
    return NextResponse.json({ ok: false, error: "需要登录" }, { status: 401 });
  }
  if (!canEdit(id, user)) {
    return NextResponse.json({ ok: false, error: "这块板对你只读" }, { status: 403 });
  }
  try {
    const body = await req.json();
    const tree = body?.tree;
    if (!tree?.rootId || typeof tree.nodes !== "object") {
      return NextResponse.json({ ok: false, error: "缺少 tree" }, { status: 400 });
    }
    const b = updateBoard(tree, "browser", id);
    return NextResponse.json({ ok: true, updatedAt: b.updatedAt, board: b.id });
  } catch {
    return NextResponse.json({ ok: false, error: "解析失败" }, { status: 400 });
  }
}
