// 本地账号：注册 / 登录 / 登出 / 当前用户 / 部署模式
import { NextRequest, NextResponse } from "next/server";
import { signUp, signIn, signOut, userFromRequest, publicUser } from "@/lib/identity";
import { publicConfig, homeBoardId } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COOKIE = "px_user";

export async function GET(req: NextRequest) {
  const u = userFromRequest(req);
  return NextResponse.json({
    user: publicUser(u),
    config: publicConfig(),
    homeBoard: u ? homeBoardId(u.id) : null,
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const action = String(body?.action ?? "");
  const token = req.cookies.get(COOKIE)?.value;

  if (action === "me") {
    // 2026-12-19 修复：原写 r.user，但 r 只在 signup/signin 分支存在，导致 build 类型错误；与 GET 同语义返回公开用户
    const u = userFromRequest(req);
    return NextResponse.json({
      ok: true, user: publicUser(u), config: publicConfig(),
      homeBoard: u ? homeBoardId(u.id) : null,
    });
  }
  if (action === "signup" || action === "signin") {
    const r = action === "signup"
      ? signUp(String(body.name ?? ""), String(body.pass ?? ""))
      : signIn(String(body.name ?? ""), String(body.pass ?? ""));
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    const res = NextResponse.json({ ok: true, user: r.user, config: publicConfig() });
    res.cookies.set(COOKIE, r.token!, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
    return res;
  }
  if (action === "signout") {
    signOut(token);
    const res = NextResponse.json({ ok: true, config: publicConfig() });
    res.cookies.set(COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
    return res;
  }
  return NextResponse.json({ ok: false, error: "未知操作" }, { status: 400 });
}
