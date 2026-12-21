"use client";

import { useLockStore, MASK } from "@/store/useLockStore";
import { useTreeStore } from "@/store/useTreeStore";
import { updateText } from "@/lib/tree";
import { requestPin } from "@/lib/pinEvents";

/** 响应式渲染用的纯函数：把锁标记折算成「是否遮挡 / 会话明文」 */
export function maskInfo(
  locked: string[],
  unlocked: string[],
  revealed: Record<string, string>,
  boardId: string,
  nodeId: string
) {
  const key = `${boardId}:${nodeId}`;
  const isLocked = locked.includes(key);
  return {
    isLocked,
    masked: isLocked && !unlocked.includes(key),
    text: revealed[key] ?? null,
  };
}

/** 这张卡当前是否应该把文字遮住 */
export function shouldMask(boardId: string, nodeId: string): boolean {
  const s = useLockStore.getState();
  return s.isLocked(boardId, nodeId) && !s.isUnlocked(boardId, nodeId);
}

function toast(detail: string) {
  window.dispatchEvent(new CustomEvent("px:toast", { detail }));
}
function changed() {
  window.dispatchEvent(new CustomEvent("px:vault-changed"));
}

/** 点遮挡文字：请求输入 PIN */
export function askUnlock(boardId: string, nodeId: string, unlockPermanent = false) {
  requestPin({ action: "verify", boardId, nodeId, unlockPermanent });
}

/** 悬浮锁按钮：切换锁状态 */
export function toggleCardLock(boardId: string, nodeId: string) {
  const s = useLockStore.getState();
  if (s.isLocked(boardId, nodeId)) {
    // 已锁：走 PIN 验证，然后永久解锁
    askUnlock(boardId, nodeId, true);
    return;
  }
  requestPin({ action: "set", boardId, nodeId });
}

async function post(body: unknown) {
  const r = await fetch("/api/vault", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}

/** 加密当前卡片：原文进保险箱，板上只留占位符 */
export async function sealCard(boardId: string, nodeId: string, pin: string): Promise<string | null> {
  const node = useTreeStore.getState().tree.nodes[nodeId];
  if (!node) return "节点不存在";
  const { status, data } = await post({ action: "seal", board: boardId, node: nodeId, pin, text: node.text });
  if (!data?.ok) return data?.error ?? `加密失败（${status}）`;
  useTreeStore.setState({ tree: updateText(useTreeStore.getState().tree, nodeId, MASK) });
  useLockStore.getState().markLocked(boardId, nodeId);
  changed();
  return null;
}

/** 解密：会话解锁只把明文放内存；permanent 时销毁密文、移除锁标记并把明文写回板上 */
export async function openCard(
  boardId: string,
  nodeId: string,
  pin: string,
  permanent: boolean
): Promise<string | null> {
  const { status, data } = await post({
    action: permanent ? "destroy" : "open",
    board: boardId, node: nodeId, pin,
  });
  if (!data?.ok) return data?.error ?? `解锁失败（${status}）`;
  const text = String(data.text ?? "");
  const s = useLockStore.getState();
  if (permanent) {
    // 永久解锁：明文回到板上（密文已销毁），并清掉会话缓存
    useTreeStore.setState({ tree: updateText(useTreeStore.getState().tree, nodeId, text) });
    s.markRemoved(boardId, nodeId);
  } else {
    // 会话解锁：明文只进内存，板上文件与推送给服务端的树仍然只有占位符
    s.markUnlocked(boardId, nodeId, text);
  }
  changed();
  toast(permanent ? "已解除这张卡的锁" : "已解锁（本次会话有效，明文不写回板上）");
  return null;
}
