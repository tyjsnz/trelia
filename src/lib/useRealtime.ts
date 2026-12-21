"use client";

import { useEffect, useRef, useState } from "react";
import type { Peer } from "./presence";

/** SSE：实时协作光标 + 板变更即时回流（替代 3s 轮询的迟滞） */
export function useRealtime(boardId: string, enabled = true) {
  const [peers, setPeers] = useState<Peer[]>([]);
  const [connected, setConnected] = useState(false);
  const clientRef = useRef<string>("");
  const lastSent = useRef(0);

  useEffect(() => {
    if (!enabled) {
      setPeers([]);
      setConnected(false);
      return;
    }
    let id = sessionStorage.getItem("px:client");
    if (!id) {
      id = `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      sessionStorage.setItem("px:client", id);
    }
    clientRef.current = id;
    const url = `/api/presence?board=${encodeURIComponent(boardId)}&client=${encodeURIComponent(id)}`;
    const es = new EventSource(url);

    es.addEventListener("hello", () => setConnected(true));
    es.addEventListener("presence", (e) => {
      try {
        const list = JSON.parse((e as MessageEvent).data) as Peer[];
        setPeers(list.filter((p) => p.clientId !== id));
      } catch {
        /* 忽略坏包 */
      }
    });
    es.addEventListener("board", () => {
      window.dispatchEvent(new CustomEvent("px:board-changed"));
    });
    // 401/403 或服务端不可达时 EventSource 会自动重连，无限刷错误；
    // 连续失败 3 次就停掉（权限问题不会自愈，重连没有意义）
    let failures = 0;
    es.onerror = () => {
      setConnected(false);
      failures += 1;
      if (failures >= 3) es.close();
    };
    es.onopen = () => {
      failures = 0;
      setConnected(true);
    };

    // 上报光标（归一化到视口，节流 ~80ms）
    const onMove = (e: MouseEvent) => {
      const now = Date.now();
      if (now - lastSent.current < 80) return;
      lastSent.current = now;
      fetch("/api/presence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          board: boardId,
          client: id,
          x: e.clientX / window.innerWidth,
          y: e.clientY / window.innerHeight,
        }),
        keepalive: true,
      }).catch(() => {});
    };
    window.addEventListener("mousemove", onMove);
    const onLeave = () => {
      fetch("/api/presence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ board: boardId, client: id, leave: true }),
        keepalive: true,
      }).catch(() => {});
    };
    window.addEventListener("pagehide", onLeave);

    return () => {
      es.close();
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("pagehide", onLeave);
      onLeave();
    };
  }, [boardId, enabled]);

  return { peers, connected };
}
