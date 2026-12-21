"use client";

import { useEffect, useState } from "react";

/** 极轻的全局提示：火焰操作、命令面板结果等共用 */
export function Toaster() {
  const [msg, setMsg] = useState("");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const h = (e: Event) => {
      const text = (e as CustomEvent<string>).detail;
      if (!text) return;
      setMsg(text);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setMsg(""), 2200);
    };
    window.addEventListener("px:toast", h);
    return () => {
      window.removeEventListener("px:toast", h);
      if (timer) clearTimeout(timer);
    };
  }, []);
  if (!msg) return null;
  return (
    <div className="px-fade-in pointer-events-none fixed bottom-12 left-1/2 z-[60] -translate-x-1/2 rounded-[6px] border border-line bg-card px-3 py-1.5 text-[11.5px] text-ink shadow-panel">
      {msg}
    </div>
  );
}
