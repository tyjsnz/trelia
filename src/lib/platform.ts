"use client";

import { useEffect, useState } from "react";

/** 是否 macOS（含 iPadOS 桌面模式）。SSR 时保守返回 false */
export function isMac(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const plat = (navigator as any).userAgentData?.platform ?? navigator.platform ?? "";
  return /Mac|iPhone|iPad|iPod/i.test(plat) || /Mac OS X/i.test(ua);
}

/** 主键标签：Mac 用 ⌘，Win / Linux 用 Ctrl */
export function modLabel(): string {
  return isMac() ? "⌘" : "Ctrl";
}

/** SSR 安全的 hook：首帧给默认值，挂载后按真实平台修正，避免 hydration 不一致 */
export function useModLabel(): string {
  const [label, setLabel] = useState("Ctrl"); // 默认按 Windows 显示，避免 Win 用户首屏看到 Mac 符号
  useEffect(() => setLabel(modLabel()), []);
  return label;
}

/** 组合键写法：⌘⏎ / Ctrl+Enter */
export function modEnter(mod: string): string {
  return mod === "⌘" ? "⌘⏎" : `${mod}+Enter`;
}

/** 组合键写法：⌘⇧F / Ctrl+Shift+F */
export function modShift(mod: string, key: string): string {
  return mod === "⌘" ? `⌘⇧${key}` : `${mod}+Shift+${key}`;
}

/** 普通组合：⌘K / Ctrl+K */
export function modKey(mod: string, key: string): string {
  return mod === "⌘" ? `⌘${key}` : `${mod}+${key}`;
}
