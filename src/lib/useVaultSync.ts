"use client";

import { useEffect } from "react";
import { useLockStore } from "@/store/useLockStore";

/** 启动时从服务端拉「哪些卡片被加密」，并监听锁变更 */
export function useVaultSync(boardId: string, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const load = () =>
      fetch(`/api/vault?board=${encodeURIComponent(boardId)}`)
        .then((r) => r.json())
        .then((d) => {
          if (Array.isArray(d?.sealed)) useLockStore.getState().setLocked(boardId, d.sealed);
        })
        .catch(() => {});
    load();
    window.addEventListener("px:vault-changed", load);
    return () => window.removeEventListener("px:vault-changed", load);
  }, [boardId, enabled]);
}
