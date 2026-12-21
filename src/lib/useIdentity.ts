"use client";

import { useCallback, useEffect, useState } from "react";

export interface PublicUser { id: string; name: string; color: string }
export interface AccessMeta {
  boardId: string;
  owner: PublicUser | null;
  visibility: "open" | "link-read" | "private";
  role: string;
  canRead: boolean;
  canEdit: boolean;
  members: Array<PublicUser & { role: string }>;
  ai: Array<{ id: string; client: string; scope: string; createdAt: number; token: string }>;
  users: Array<{ id: string; name: string; color: string }>;
  config: { mode: string; requireLogin: boolean; allowSignup: boolean };
  homeBoard: string | null;
}

export function useIdentity(boardId: string) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [meta, setMeta] = useState<AccessMeta | null>(null);
  const [config, setConfig] = useState<{ mode: string; requireLogin: boolean; allowSignup: boolean } | null>(null);

  const refresh = useCallback(() => {
    Promise.all([
      fetch("/api/auth").then((r) => r.json()).catch(() => ({})),
      fetch(`/api/access?board=${encodeURIComponent(boardId)}`).then((r) => r.json()).catch(() => null),
    ]).then(([a, m]) => {
      setUser(a?.user ?? null);
      setMeta(m ?? null);
      setConfig(a?.config ?? m?.config ?? null);
    });
  }, [boardId]);

  useEffect(() => { refresh(); }, [refresh]);

  const auth = async (action: "signup" | "signin" | "signout", name = "", pass = "") => {
    const r = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, name, pass }),
    });
    const d = await r.json();
    if (!d?.ok) return d?.error ?? "操作失败";
    refresh();
    return null;
  };

  const access = async (body: Record<string, unknown>) => {
    const r = await fetch("/api/access", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, board: boardId }),
    });
    const d = await r.json();
    if (!d?.ok) return { error: d?.error ?? "操作失败" };
    if (d.meta) setMeta(d.meta);
    else refresh();
    return { connection: d.connection };
  };

  return { user, meta, config, refresh, auth, access };
}
