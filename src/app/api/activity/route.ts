// 活动历史：谁改了什么（"editors see who changed what"）
import { NextRequest, NextResponse } from "next/server";
import { getActivity, safeBoardId } from "@/lib/boardStore";
import { userFromRequest, canRead } from "@/lib/identity";
import { REQUIRE_LOGIN } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const id = safeBoardId(req.nextUrl.searchParams.get("board"));
  const user = userFromRequest(req);
  if (REQUIRE_LOGIN && !user) return NextResponse.json({ entries: [] }, { status: 401 });
  if (!canRead(id, user)) return NextResponse.json({ entries: [] }, { status: 403 });
  const limitRaw = Number(req.nextUrl.searchParams.get("limit"));
  const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(200, limitRaw)) : 60;
  return NextResponse.json({ board: id, entries: getActivity(id, limit) });
}
