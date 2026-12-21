"use client";

import { useState } from "react";
import clsx from "clsx";
import { useIdentity } from "@/lib/useIdentity";
import { useDragPanel } from "@/lib/useDragPanel";

const VIS: Array<["open" | "link-read" | "private", string, string]> = [
  ["open", "链接可编辑", "拿到链接的人可以改"],
  ["link-read", "链接只读", "拿到链接的人只能看"],
  ["private", "仅成员", "只有被邀请的人能打开"],
];

export function AccessPanel({ open, onClose, boardId }: { open: boolean; onClose: () => void; boardId: string }) {
  const { user, meta, config, auth, access } = useIdentity(boardId);
  const { offset, onPointerDown } = useDragPanel();
  const [name, setName] = useState("");
  const [pass, setPass] = useState("");
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [err, setErr] = useState("");
  const [member, setMember] = useState("");
  const [client, setClient] = useState("ChatGPT");
  const [scope, setScope] = useState<"read" | "edit">("read");

  if (!open) return null;
  const owner = meta?.role === "owner";

  const run = async (fn: () => Promise<string | null | { error?: string }>) => {
    const r = await fn();
    if (typeof r === "string" && r) setErr(r);
    else if (r && typeof r === "object" && r.error) setErr(r.error);
    else setErr("");
  };

  const copy = (v: string) => {
    navigator.clipboard?.writeText(v);
    window.dispatchEvent(new CustomEvent("px:toast", { detail: "已复制连接令牌" }));
  };

  return (
    <div className="fixed inset-0 z-[50] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-ink/20 backdrop-blur-[1px]" onClick={onClose} />
      <div
        className="px-pop relative flex max-h-[86vh] w-[480px] max-w-full flex-col overflow-hidden rounded-[10px] border border-line bg-card shadow-panel"
        style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}
      >
        <div onPointerDown={onPointerDown} className="flex cursor-move select-none items-center justify-between border-b border-line px-4 py-3">
          <div>
            <div className="font-serif text-[15px] font-medium tracking-[-0.01em]">权限与连接</div>
            <div className="mt-0.5 flex items-center gap-1.5 font-mono text-2xs text-muted">
              <span>board / {boardId}</span>
              {config && (
                <span className={clsx(
                  "rounded-[3px] px-1 py-[1px] font-sans",
                  config.requireLogin ? "bg-check/10 text-check" : "bg-canvas text-muted"
                )}>
                  {config.requireLogin ? "team · 强制登录" : "local · 匿名可用"}
                </span>
              )}
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded px-1.5 py-1 text-muted hover:bg-canvas hover:text-ink">✕</button>
        </div>

        <div className="min-h-0 flex-1 overflow-auto px-4 py-3">
          {/* 账号 */}
          <section>
            <h2 className="mb-2 text-2xs uppercase tracking-[0.1em] text-muted">你的身份</h2>
            {user ? (
              <div className="flex items-center gap-2 rounded-card border border-line bg-canvas/40 px-3 py-2">
                <span className="h-4 w-4 rounded-full" style={{ backgroundColor: user.color }} />
                <span className="text-[12.5px] text-ink">{user.name}</span>
                <span className="ml-auto text-2xs text-muted">在这块板上的角色：{meta?.role ?? "…"}</span>
                <button type="button" onClick={() => run(() => auth("signout"))} className="text-2xs text-muted hover:text-ink">登出</button>
              </div>
            ) : (
              <div className="rounded-card border border-line bg-canvas/40 p-3">
                <div className="mb-2 flex gap-3 text-[11.5px]">
                  <button type="button" onClick={() => setMode("signup")} className={mode === "signup" ? "font-medium text-ink" : "text-muted"}>注册</button>
                  <button type="button" onClick={() => setMode("signin")} className={mode === "signin" ? "font-medium text-ink" : "text-muted"}>登录</button>
                  <span className="ml-auto text-2xs text-muted">不登录也能用，认领板才需要</span>
                </div>
                <div className="flex gap-1.5">
                  <input value={name} onChange={(e) => setName(e.target.value)} placeholder="名字" className="min-w-0 flex-1 rounded-[5px] border border-line bg-card px-2 py-1.5 text-[11.5px] outline-none focus:border-lineStrong" />
                  <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="密码" className="min-w-0 flex-1 rounded-[5px] border border-line bg-card px-2 py-1.5 text-[11.5px] outline-none focus:border-lineStrong" />
                  <button type="button" onClick={() => run(() => auth(mode, name, pass))} className="rounded-[5px] bg-ink px-2.5 py-1.5 text-[11.5px] font-medium text-white hover:bg-ink/90">
                    {mode === "signup" ? "注册" : "登录"}
                  </button>
                </div>
              </div>
            )}
            {err && <div className="mt-1.5 text-[11.5px] text-warm">{err}</div>}
          </section>

          {/* 板权限 */}
          <section className="mt-5 border-t border-line pt-4">
            <h2 className="mb-2 text-2xs uppercase tracking-[0.1em] text-muted">板的访问权限</h2>
            <div className="text-[12px] text-soft">
              {meta?.owner ? <>拥有者：<span className="text-ink">{meta.owner.name}</span></> : "这块板还没被认领，任何人拿到链接都可编辑。"}
            </div>
            {!meta?.owner && user && (
              <button type="button" onClick={() => run(() => access({ action: "claim" }).then((r) => r.error ?? null))} className="mt-2 rounded-[5px] border border-line px-2.5 py-1.5 text-[11.5px] text-soft hover:border-lineStrong hover:text-ink">
                认领这块板
              </button>
            )}
            {owner && (
              <>
                <div className="mt-2 flex flex-col gap-1">
                  {VIS.map(([v, label, desc]) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => run(() => access({ action: "visibility", visibility: v }).then((r) => r.error ?? null))}
                      className={clsx(
                        "flex items-center gap-2 rounded-[5px] border px-2.5 py-1.5 text-left transition-colors",
                        meta?.visibility === v ? "border-ink/20 bg-ink/[0.04]" : "border-line hover:border-lineStrong"
                      )}
                    >
                      <span className={clsx("h-[10px] w-[10px] rounded-full border", meta?.visibility === v ? "border-ink bg-ink" : "border-lineStrong")} />
                      <span className="text-[11.5px] text-ink">{label}</span>
                      <span className="text-2xs text-muted">{desc}</span>
                    </button>
                  ))}
                </div>
                <div className="mt-3">
                  <div className="mb-1 text-2xs text-muted">成员（按名字邀请，reader 只读 / editor 可改）</div>
                  <div className="flex gap-1.5">
                    <input value={member} onChange={(e) => setMember(e.target.value)} placeholder="对方的名字" className="min-w-0 flex-1 rounded-[5px] border border-line bg-card px-2 py-1.5 text-[11.5px] outline-none focus:border-lineStrong" />
                    <button type="button" onClick={() => { run(() => access({ action: "member", name: member, role: "editor" }).then((r) => r.error ?? null)); setMember(""); }} className="rounded-[5px] border border-line px-2 py-1.5 text-[11px] hover:text-ink">设为编辑</button>
                    <button type="button" onClick={() => { run(() => access({ action: "member", name: member, role: "reader" }).then((r) => r.error ?? null)); setMember(""); }} className="rounded-[5px] border border-line px-2 py-1.5 text-[11px] hover:text-ink">设为只读</button>
                  </div>
                  {meta?.members?.length ? (
                    <div className="mt-2 flex flex-col gap-1">
                      {meta.members.map((m) => (
                        <div key={m.id} className="flex items-center gap-2 text-[11.5px]">
                          <span className="h-3 w-3 rounded-full" style={{ backgroundColor: m.color }} />
                          <span className="text-ink">{m.name}</span>
                          <span className="text-2xs text-muted">{m.role}</span>
                          <button type="button" onClick={() => run(() => access({ action: "member", name: m.name, role: "none" }).then((r) => r.error ?? null))} className="ml-auto text-2xs text-muted hover:text-warm">移除</button>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              </>
            )}
          </section>

          {/* AI 连接 */}
          <section className="mt-5 border-t border-line pt-4">
            <h2 className="mb-1 text-2xs uppercase tracking-[0.1em] text-muted">AI connections</h2>
            <p className="mb-2 text-2xs leading-relaxed text-muted">
              连接只作用于这块板。Read 是默认；Edit 需要你在这里显式批准。撤销后立即停止，活动历史保留。
            </p>
            {owner ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <input value={client} onChange={(e) => setClient(e.target.value)} className="w-28 rounded-[5px] border border-line bg-card px-2 py-1.5 text-[11.5px] outline-none focus:border-lineStrong" />
                <select value={scope} onChange={(e) => setScope(e.target.value as "read" | "edit")} className="rounded-[5px] border border-line bg-card px-1.5 py-1.5 text-[11.5px]">
                  <option value="read">Read</option>
                  <option value="edit">Edit</option>
                </select>
                <button type="button" onClick={() => run(() => access({ action: "connect-ai", client, scope }).then((r) => r.error ?? null))} className="rounded-[5px] bg-ink px-2.5 py-1.5 text-[11.5px] font-medium text-white hover:bg-ink/90">批准连接</button>
              </div>
            ) : (
              <div className="text-[11.5px] text-muted">认领这块板后可以管理 AI 连接。</div>
            )}

            {meta?.ai?.length ? (
              <div className="mt-2 flex flex-col gap-1.5">
                {meta.ai.map((c) => (
                  <div key={c.id} className="flex items-center gap-2 rounded-[5px] border border-line px-2 py-1.5">
                    <span className="text-[11.5px] text-ink">{c.client}</span>
                    <span className={clsx("rounded-[3px] px-1 py-[1px] text-2xs", c.scope === "edit" ? "bg-warm/10 text-warm" : "bg-canvas text-muted")}>{c.scope}</span>
                    <button type="button" onClick={() => copy(c.token)} className="font-mono text-2xs text-muted hover:text-ink" title="复制 Bearer token">复制令牌</button>
                    {owner && <button type="button" onClick={() => run(() => access({ action: "revoke-ai", id: c.id }).then((r) => r.error ?? null))} className="ml-auto text-2xs text-muted hover:text-warm">撤销</button>}
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-2 text-[11.5px] text-muted">还没有 AI 连接。</div>
            )}
          </section>
        </div>

        <div className="border-t border-line px-4 py-2 text-2xs leading-relaxed text-muted">
          本地账号与权限仅存于 .data/identity.json，密码用 scrypt 加盐哈希；不含第三方 OAuth 服务。
          {config?.requireLogin
            ? "当前是团队模式：每人一块私有板，共享需邀请成员或改可见性。"
            : "当前是本机模式：匿名可读写，发布到公网前请设置 PX_MODE=team。"}
        </div>
      </div>
    </div>
  );
}
