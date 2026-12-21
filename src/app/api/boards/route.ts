// 板管理：创建分享板 / 列出当前账号可见的板
import { NextRequest, NextResponse } from "next/server";
import { createBoard, listBoards, getBoard, safeBoardId } from "@/lib/boardStore";
import { userFromRequest, canRead, claimBoard, boardsForUser } from "@/lib/identity";
import { REQUIRE_LOGIN } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = userFromRequest(req);
  if (REQUIRE_LOGIN && !user) return NextResponse.json({ boards: [] }, { status: 401 });
  const visible = new Set(boardsForUser(user));
  return NextResponse.json({ boards: listBoards().filter((b) => visible.has(b.id)) });
}

export async function POST(req: NextRequest) {
  const user = userFromRequest(req);
  if (REQUIRE_LOGIN && !user) {
    return NextResponse.json({ ok: false, error: "需要登录" }, { status: 401 });
  }
  try {
    const body = (await req.json()) ?? {};
    let tree = body.tree;
    if (!tree?.rootId || typeof tree.nodes !== "object") {
      const src = getBoard(safeBoardId(body.from));
      if (!src) return NextResponse.json({ ok: false, error: "源板不存在" }, { status: 404 });
      if (REQUIRE_LOGIN && !canRead(src.id, user)) {
        return NextResponse.json({ ok: false, error: "无权复制这块板" }, { status: 403 });
      }
      tree = src.tree;
    }
    const rec = createBoard(tree, String(body.title ?? ""));
    // 团队模式：新板自动归创建者所有且私有，避免又变成「谁都能改」
    if (REQUIRE_LOGIN && user) claimBoard(rec.id, user);
    return NextResponse.json({ ok: true, id: rec.id });
  } catch {
    return NextResponse.json({ ok: false, error: "解析失败" }, { status: 400 });
  }
}
