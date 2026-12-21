// PIN 锁卡片：真加密（AES-256-GCM，密钥由 PIN 派生且不落盘）
import { NextRequest, NextResponse } from "next/server";
import { seal, open, destroy, isSealed, sealedNodes } from "@/lib/vault";
import { safeBoardId } from "@/lib/boardStore";
import { userFromRequest, canRead, canEdit } from "@/lib/identity";
import { REQUIRE_LOGIN } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const board = safeBoardId(req.nextUrl.searchParams.get("board"));
  const gu = userFromRequest(req);
  if (REQUIRE_LOGIN && !gu) return NextResponse.json({ sealed: [] }, { status: 401 });
  if (!canRead(board, gu)) return NextResponse.json({ sealed: [] }, { status: 403 });
  const node = req.nextUrl.searchParams.get("node");
  if (node) return NextResponse.json({ board, node, sealed: isSealed(board, node) });
  return NextResponse.json({ board, sealed: sealedNodes(board) });
}

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({}));
  const u = userFromRequest(req);
  if (REQUIRE_LOGIN && !u) return NextResponse.json({ ok: false, error: "需要登录" }, { status: 401 });
  const board = safeBoardId(b?.board);
  if (!canEdit(board, u)) return NextResponse.json({ ok: false, error: "这块板对你只读" }, { status: 403 });
  const node = String(b?.node ?? "");
  const pin = String(b?.pin ?? "");
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(node)) return NextResponse.json({ ok: false, error: "无效节点" }, { status: 400 });
  if (!/^\d{4,6}$/.test(pin)) return NextResponse.json({ ok: false, error: "PIN 需为 4–6 位数字" }, { status: 400 });

  if (b?.action === "seal") {
    const text = String(b?.text ?? "");
    if (!text.trim()) return NextResponse.json({ ok: false, error: "没有内容可加密" }, { status: 400 });
    const ok = seal(board, node, text, pin);
    return ok
      ? NextResponse.json({ ok: true, sealed: true })
      : NextResponse.json({ ok: false, error: "加密失败" }, { status: 500 });
  }
  if (b?.action === "open") {
    const text = open(board, node, pin);
    return text === null
      ? NextResponse.json({ ok: false, error: "PIN 不对或卡片已损坏" }, { status: 401 })
      : NextResponse.json({ ok: true, text });
  }
  if (b?.action === "destroy") {
    // 需要先验证 PIN，避免别人随手删掉密文
    const text = open(board, node, pin);
    if (text === null) return NextResponse.json({ ok: false, error: "PIN 不对" }, { status: 401 });
    destroy(board, node);
    return NextResponse.json({ ok: true, text });
  }
  return NextResponse.json({ ok: false, error: "未知操作" }, { status: 400 });
}
