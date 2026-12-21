// 板权限 / 成员 / AI 连接管理（"Access → AI connections"）
import { NextRequest, NextResponse } from "next/server";
import {
  userFromRequest, metaView, claimBoard, setVisibility, setMemberRole,
  createAiConnection, revokeAiConnection, roleFor, type Visibility,
} from "@/lib/identity";
import { safeBoardId } from "@/lib/boardStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const idOf = (req: NextRequest) => safeBoardId(req.nextUrl.searchParams.get("board"));

export async function GET(req: NextRequest) {
  const user = userFromRequest(req);
  return NextResponse.json(metaView(idOf(req), user));
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const board = safeBoardId(body?.board ?? req.nextUrl.searchParams.get("board"));
  const user = userFromRequest(req);
  const action = String(body?.action ?? "");

  if (action === "claim") {
    if (!user) return NextResponse.json({ ok: false, error: "先登录才能认领这块板" }, { status: 401 });
    claimBoard(board, user);
    return NextResponse.json({ ok: true, meta: metaView(board, user) });
  }
  if (action === "visibility" || action === "member" || action === "connect-ai" || action === "revoke-ai") {
    const r = roleFor(board, user);
    if (r !== "owner") return NextResponse.json({ ok: false, error: "只有板的拥有者能改权限" }, { status: 403 });
  }

  if (action === "visibility") {
    const v = String(body.visibility) as Visibility;
    if (!["open", "link-read", "private"].includes(v)) return NextResponse.json({ ok: false, error: "无效可见性" }, { status: 400 });
    setVisibility(board, v);
  } else if (action === "member") {
    setMemberRole(board, String(body.name ?? ""), body.role);
  } else if (action === "connect-ai") {
    const scope = body.scope === "edit" ? "edit" : "read";
    const c = createAiConnection(board, String(body.client ?? "MCP client"), scope);
    // 只在创建时返回一次明文 token，之后列表里也留一份方便本地复制
    return NextResponse.json({ ok: true, connection: c, meta: metaView(board, user) });
  } else if (action === "revoke-ai") {
    const ok = revokeAiConnection(board, String(body.id ?? ""));
    if (!ok) return NextResponse.json({ ok: false, error: "连接不存在" }, { status: 404 });
  } else {
    return NextResponse.json({ ok: false, error: "未知操作" }, { status: 400 });
  }
  return NextResponse.json({ ok: true, meta: metaView(board, user) });
}
