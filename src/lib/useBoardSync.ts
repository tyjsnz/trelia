"use client";

// 浏览器 <-> 服务端 计划板同步
// - 启动时拉一次服务端树（MCP 可能已经改过）
// - 本地树变化时防抖 600ms 推上去
// - SSE 的 board 事件即时回流；3s 轮询作为断线兜底
// 关键：远程拉回的树不能再推上去，否则会把 AI 的改动「回声」成人工改动。
import { useEffect, useRef } from "react";
import { useTreeStore } from "@/store/useTreeStore";
import type { TreeState } from "./tree";

const PUSH_DEBOUNCE = 600;
const POLL_INTERVAL = 3000;

export function useBoardSync(boardId: string = "default") {
  const tree = useTreeStore((s) => s.tree);
  const lastPushedAt = useRef<number>(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const remoteStamp = useRef<number>(0);
  const blocked = useRef(false);     // 分享链接无权访问时，禁止任何写入
  const skipNextPush = useRef(false);// 远程拉回导致的本地变化，不要再推上去
  const q = `?board=${encodeURIComponent(boardId)}`;

  // 从服务端拉一次；只有来源非人工时才回流到界面
  const pullRemote = () => {
    if (blocked.current) return;
    return fetch(`/api/board${q}`)
      .then(async (r) => ({ status: r.status, data: await r.json().catch(() => ({})) }))
      .then(({ status, data }) => {
        if (status === 401 || data?.reason === "login") {
          blocked.current = true;
          window.dispatchEvent(new CustomEvent("px:need-login"));
          return;
        }
        if (status === 403 || data?.reason === "private") {
          blocked.current = true;
          window.dispatchEvent(new CustomEvent("px:no-access", { detail: { board: boardId, reason: "private" } }));
          return;
        }
        if (status === 404 || data?.exists === false) {
          blocked.current = true;
          window.dispatchEvent(new CustomEvent("px:no-access", { detail: { board: boardId } }));
          return;
        }
        if (!data?.tree) return;
        const stamp = data.updatedAt ?? 0;
        if (stamp <= remoteStamp.current) return;
        remoteStamp.current = stamp;
        if (data.source === "mcp" || data.source === "share") {
          skipNextPush.current = true;
          useTreeStore.setState({ tree: data.tree as TreeState });
          window.dispatchEvent(new CustomEvent("px:toast", { detail: "AI 刚改动了这块板" }));
        }
      })
      .catch(() => {});
  };

  // 首次拉取
  useEffect(() => {
    let alive = true;
    blocked.current = false;
    fetch(`/api/board${q}`)
      .then(async (r) => ({ status: r.status, data: await r.json().catch(() => ({})) }))
      .then(({ status, data }) => {
        if (!alive) return;
        if (status === 401 || data?.reason === "login") {
          blocked.current = true;
          window.dispatchEvent(new CustomEvent("px:need-login"));
          return;
        }
        if (status === 403 || data?.reason === "private" || status === 404 || data?.exists === false) {
          blocked.current = true;
          window.dispatchEvent(new CustomEvent("px:no-access", { detail: { board: boardId, reason: status === 403 ? "private" : "missing" } }));
          return;
        }
        if (!data?.tree) return;
        remoteStamp.current = data.updatedAt ?? 0;
        // 首次进入某块板：服务端是权威。无条件采用它的树，否则本地那棵
        // 不同 id 的种子树会被 600ms 后推上去，覆盖服务端内容并刷出一堆
        // 假的「新增/删除」活动记录；多人/多端场景下更容易互相覆盖。
        skipNextPush.current = true;
        useTreeStore.setState({ tree: data.tree as TreeState });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [boardId, q]);

  // 本地变化 -> 推送
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (blocked.current) return;
    if (skipNextPush.current) {
      skipNextPush.current = false;
      return;
    }
    timer.current = setTimeout(() => {
      if (blocked.current || skipNextPush.current) {
        skipNextPush.current = false;
        return;
      }
      lastPushedAt.current = Date.now();
      fetch(`/api/board${q}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tree }),
      })
        .then(async (r) => {
          if (r.status === 403) {
            window.dispatchEvent(new CustomEvent("px:toast", { detail: "这块板对你只读，改动没有保存" }));
            return {};
          }
          return r.json();
        })
        .then((d: { updatedAt?: number }) => {
          if (d?.updatedAt) remoteStamp.current = d.updatedAt;
        })
        .catch(() => {});
    }, PUSH_DEBOUNCE);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [tree, q]);

  // SSE 即时回流 + 轮询兜底
  useEffect(() => {
    const onChanged = () => {
      if (Date.now() - lastPushedAt.current < 1200) return;
      pullRemote();
    };
    window.addEventListener("px:board-changed", onChanged);
    const id = setInterval(() => {
      if (Date.now() - lastPushedAt.current < 2000) return;
      pullRemote();
    }, POLL_INTERVAL);
    return () => {
      window.removeEventListener("px:board-changed", onChanged);
      clearInterval(id);
    };
  }, [q]);
}
