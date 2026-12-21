"use client";

import { useEffect, useState } from "react";
import { validPin } from "@/store/useLockStore";
import { sealCard, openCard } from "@/lib/lockUI";
import type { PinRequest } from "@/lib/pinEvents";

/** 通过 px:pin 事件唤起；页面只挂一个实例 */
export function PinModal() {
  const [req, setReq] = useState<PinRequest | null>(null);
  const [value, setValue] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const h = (e: Event) => {
      const d = (e as CustomEvent<PinRequest>).detail;
      if (!d) return;
      setReq(d);
      setValue("");
      setErr("");
    };
    window.addEventListener("px:pin", h);
    return () => window.removeEventListener("px:pin", h);
  }, []);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") setReq(null);
    };
    if (req) window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [req]);

  if (!req) return null;
  const setting = req.action === "set";

  const submit = async () => {
    if (!validPin(value)) {
      setErr("请输入 4–6 位数字");
      return;
    }
    setBusy(true);
    setErr("");
    const error = setting
      ? await sealCard(req.boardId, req.nodeId, value)
      : await openCard(req.boardId, req.nodeId, value, !!req.unlockPermanent);
    setBusy(false);
    if (error) {
      setErr(error);
      setValue("");
      return;
    }
    if (setting) window.dispatchEvent(new CustomEvent("px:toast", { detail: "已加密锁住这张卡 · 板上只留占位符" }));
    setReq(null);
    setValue("");
  };

  return (
    <div className="fixed inset-0 z-[55] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-ink/25 backdrop-blur-[2px]" onClick={() => setReq(null)} />
      <div className="px-pop relative w-[340px] max-w-full overflow-hidden rounded-[10px] border border-line bg-card shadow-panel">
        <div className="border-b border-line px-4 py-3">
          <div className="font-serif text-[15px] font-medium tracking-[-0.01em]">
            {setting ? "设一个 PIN 来加密这张卡" : "输入 PIN 解锁"}
          </div>
          <div className="mt-0.5 text-[11.5px] text-muted">
            {setting
              ? "原文会用这个 PIN 加密后单独存放，板上只留占位符。"
              : req.unlockPermanent ? "验证后会永久解除这张卡的锁。" : "解锁只在本次标签页有效，刷新后需重新输入。"}
          </div>
        </div>

        <div className="p-4">
          <input
            autoFocus
            type="password"
            inputMode="numeric"
            value={value}
            onChange={(e) => {
              setValue(e.target.value.replace(/\D/g, "").slice(0, 6));
              setErr("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !busy) submit();
            }}
            placeholder="••••"
            className="w-full rounded-[6px] border border-line bg-canvas/50 px-3 py-2.5 text-center font-mono text-[18px] tracking-[0.3em] text-ink outline-none focus:border-lineStrong"
          />
          {err && <div className="mt-2 text-center text-[11.5px] text-warm">{err}</div>}
          <div className="mt-3 flex justify-end gap-1.5">
            <button type="button" onClick={() => setReq(null)} className="rounded-[5px] px-2.5 py-1.5 text-[11.5px] text-soft hover:bg-canvas">
              取消
            </button>
            <button
              type="button"
              onClick={submit}
              disabled={busy}
              className="rounded-[5px] bg-ink px-3 py-1.5 text-[11.5px] font-medium text-white hover:bg-ink/90 disabled:opacity-50"
            >
              {busy ? "处理中…" : setting ? "加密并锁住" : "解锁"}
            </button>
          </div>
          <p className="mt-3 border-t border-line pt-3 text-2xs leading-relaxed text-muted">
            AES-256-GCM，密钥由 PIN 现场派生，PIN 与密钥都不落盘，服务端也无法单独还原。忘了 PIN 无法找回这张卡的原文。
          </p>
        </div>
      </div>
    </div>
  );
}
