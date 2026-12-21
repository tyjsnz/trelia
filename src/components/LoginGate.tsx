"use client";

import { useState } from "react";
import clsx from "clsx";
import { useIdentity } from "@/lib/useIdentity";

/**
 * 团队模式的全屏登录门：没登录时整个应用被挡在这里，
 * 所有 API 也会返回 401，所以不只是「界面上看不到」。
 */
// 2026-12-19 children 改为可选：page.tsx 既把它当包装组件用（带 children），
// 也当独立登录门用（不带 children，此时必然渲染登录页）
export function LoginGate({ boardId, children }: { boardId: string; children?: React.ReactNode }) {
  const { user, config, auth } = useIdentity(boardId);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [pass, setPass] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  // 配置还没到 / 本地模式 / 已登录：正常渲染应用
  if (!config) return <>{children}</>;
  if (!config.requireLogin || user) return <>{children}</>;

  const submit = async () => {
    setBusy(true);
    setErr("");
    const error = await auth(mode, name, pass);
    setBusy(false);
    if (error) setErr(error);
    else {
      // 登录后跳到自己的个人板，避免停留在别人的 ?board= 链接上
      const r = await fetch("/api/auth").then((x) => x.json()).catch(() => ({}));
      const target = r?.homeBoard ?? (r?.user?.id ? `home-${r.user.id}` : null);
      if (target) {
        const url = new URL(window.location.href);
        url.searchParams.set("board", target);
        window.location.href = url.toString();
      } else {
        window.location.reload();
      }
    }
  };

  return (
    <div className="flex h-screen w-screen flex-col items-center justify-center bg-canvas px-4 text-ink">
      <div className="px-pop w-[380px] max-w-full overflow-hidden rounded-[10px] border border-line bg-card shadow-panel">
        <div className="border-b border-line px-5 py-4">
          <div className="flex items-center gap-2">
            <div className="h-5 w-5 rounded bg-ink" />
            <span className="font-serif text-[17px] font-medium tracking-[-0.02em]">trelia</span>
            <span className="rounded bg-canvas px-1.5 py-0.5 text-2xs text-muted">beta</span>
          </div>
          <h1 className="mt-4 font-serif text-[22px] leading-tight tracking-[-0.03em]">
            Plan alone. Build together.
          </h1>
          <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
            这台服务器开启了团队模式。登录后你会进入自己的私有计划板，只有被邀请的人才能看到别人的板。
          </p>
        </div>

        <div className="p-5">
          {config.allowSignup && (
            <div className="mb-3 flex gap-4 text-[12px]">
              <button type="button" onClick={() => { setMode("signin"); setErr(""); }} className={mode === "signin" ? "font-medium text-ink" : "text-muted hover:text-soft"}>
                登录
              </button>
              <button type="button" onClick={() => { setMode("signup"); setErr(""); }} className={mode === "signup" ? "font-medium text-ink" : "text-muted hover:text-soft"}>
                注册新账号
              </button>
            </div>
          )}

          <div className="flex flex-col gap-2">
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !busy) submit(); }}
              placeholder="名字"
              className="rounded-[6px] border border-line bg-canvas/40 px-3 py-2 text-[12.5px] outline-none focus:border-lineStrong"
            />
            <input
              type="password"
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !busy) submit(); }}
              placeholder="密码（至少 4 位）"
              className="rounded-[6px] border border-line bg-canvas/40 px-3 py-2 text-[12.5px] outline-none focus:border-lineStrong"
            />
          </div>

          {err && <div className="mt-2 text-[11.5px] text-warm">{err}</div>}

          <button
            type="button"
            onClick={submit}
            disabled={busy || !name.trim() || !pass}
            className={clsx(
              "mt-3 w-full rounded-[6px] py-2 text-[12.5px] font-medium transition-colors",
              busy || !name.trim() || !pass ? "cursor-not-allowed bg-line text-muted" : "bg-ink text-white hover:bg-ink/90"
            )}
          >
            {busy ? "处理中…" : mode === "signup" ? "注册并进入我的板" : "登录"}
          </button>

          {!config.allowSignup && (
            <p className="mt-3 text-2xs leading-relaxed text-muted">自助注册已关闭，请联系服务器管理员添加账号。</p>
          )}
        </div>

        <div className="border-t border-line px-5 py-3 text-2xs leading-relaxed text-muted">
          账号仅存于本机 .data/identity.json，密码 scrypt 加盐哈希；没有第三方 OAuth。
          <br />
          部署模式：team（PX_MODE=team）。改回 PX_MODE=local 可恢复匿名可用的本机模式。
        </div>
      </div>
    </div>
  );
}
