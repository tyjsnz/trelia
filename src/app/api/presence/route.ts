// SSE：实时协作光标 + 板变更事件
// GET  /api/presence?board=x&client=<id>  建立流（推 presence / board / hello）
// POST /api/presence                      上报自己的光标或离开
import { NextRequest, NextResponse } from "next/server";
import { setPeer, removePeer, listPeers, subscribeStream } from "@/lib/presence";
import { userFromRequest } from "@/lib/identity";
import { safeBoardId } from "@/lib/boardStore";
import { canRead } from "@/lib/identity";
import { REQUIRE_LOGIN } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function safeClient(v: unknown): string {
  const s = typeof v === "string" ? v : "";
  return /^[a-zA-Z0-9_-]{1,64}$/.test(s) ? s : "anon-" + Math.random().toString(36).slice(2, 8);
}

export async function GET(req: NextRequest) {
  const board = safeBoardId(req.nextUrl.searchParams.get("board"));
  const client = safeClient(req.nextUrl.searchParams.get("client"));
  const gu = userFromRequest(req);
  if (REQUIRE_LOGIN && (!gu || !canRead(board, gu))) {
    return NextResponse.json({ ok: false, error: "需要登录且有权访问这块板" }, { status: 401 });
  }
  const encoder = new TextEncoder();
  let off: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;
  let closed = false;

  const stream = new ReadableStream({
    start(controller) {
      const send = (payload: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(payload));
        } catch {
          cleanup();
        }
      };
      const cleanup = () => {
        if (closed) return;
        closed = true;
        off?.();
        if (heartbeat) clearInterval(heartbeat);
        removePeer(board, client);
        try {
          controller.close();
        } catch {
          /* 已关闭 */
        }
      };
      off = subscribeStream(board, send);
      send(`event: hello\ndata: ${JSON.stringify({ board, client })}\n\n`);
      send(`event: presence\ndata: ${JSON.stringify(listPeers(board))}\n\n`);
      heartbeat = setInterval(() => send(`: ping\n\n`), 15_000);
      req.signal?.addEventListener?.("abort", cleanup);
    },
    cancel() {
      closed = true;
      off?.();
      if (heartbeat) clearInterval(heartbeat);
      removePeer(board, client);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const board = safeBoardId(body?.board);
  const client = safeClient(body?.client);
  if (REQUIRE_LOGIN && (!userFromRequest(req) || !canRead(board, userFromRequest(req)))) {
    return NextResponse.json({ ok: true, peers: [] }, { status: 401 });
  }
  if (body?.leave) {
    removePeer(board, client);
    return NextResponse.json({ ok: true });
  }
  const user = userFromRequest(req);
  const p = {
    clientId: client,
    boardId: board,
    name: user?.name ?? (typeof body?.name === "string" ? body.name.slice(0, 24) : "访客"),
    color: user?.color ?? "#8a63a8",
    x: Math.max(0, Math.min(1, Number(body?.x) || 0)),
    y: Math.max(0, Math.min(1, Number(body?.y) || 0)),
    at: Date.now(),
  };
  return NextResponse.json({ ok: true, peers: setPeer(p) });
}
