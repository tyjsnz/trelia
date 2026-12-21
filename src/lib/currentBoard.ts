"use client";

/** 从 URL 读当前板 ID（与 page.tsx 的规则一致），供散落在各视图里的组件使用 */
export function currentBoardId(): string {
  if (typeof window === "undefined") return "default";
  const p = new URLSearchParams(window.location.search).get("board");
  return p && /^[a-zA-Z0-9_-]{1,64}$/.test(p) ? p : "default";
}
