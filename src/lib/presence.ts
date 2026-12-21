// 服务端在场状态（实时协作光标 + 板变更广播）
import { subscribe as subscribeBoard } from "./boardStore";

export interface Peer {
  clientId: string;
  boardId: string;
  name: string;
  color: string;
  x: number;   // 视口归一化坐标 0..1
  y: number;
  at: number;
}

interface PresenceGlobal {
  peers: Map<string, Map<string, Peer>>; // boardId -> clientId -> peer
  listeners: Map<string, Set<(data: string) => void>>;
}
const g = globalThis as unknown as { __pxPresence?: PresenceGlobal };
if (!g.__pxPresence) g.__pxPresence = { peers: new Map(), listeners: new Map() };
const store = g.__pxPresence!;

const TTL = 20_000;

// 板变更只订阅一次，再按 boardId 广播给该板的所有 SSE 连接；
// 若每个连接各订一次，N 个连接会把一次改动放大成 N² 条事件。
subscribeBoard((id) => emit(id, "board", { boardId: id, at: Date.now() }));

export function setPeer(p: Peer): Peer[] {
  const key = /^[a-zA-Z0-9_-]{1,64}$/.test(p.boardId) ? p.boardId : "default";
  if (!store.peers.has(key)) store.peers.set(key, new Map());
  store.peers.get(key)!.set(p.clientId, { ...p, boardId: key, at: Date.now() });
  const list = listPeers(key);
  emit(key, "presence", list.filter((x) => x.clientId !== p.clientId).concat(list.find((x) => x.clientId === p.clientId) ?? []));
  return list;
}

export function removePeer(boardId: string, clientId: string) {
  const m = store.peers.get(boardId);
  if (!m) return;
  m.delete(clientId);
  emit(boardId, "presence", listPeers(boardId));
}

export function listPeers(boardId: string): Peer[] {
  const m = store.peers.get(boardId);
  if (!m) return [];
  const now = Date.now();
  let changed = false;
  for (const [k, v] of m) {
    if (now - v.at > TTL) {
      m.delete(k);
      changed = true;
    }
  }
  if (changed) emit(boardId, "presence", [...m.values()]);
  return [...m.values()];
}

function emit(boardId: string, event: string, data: unknown) {
  const set = store.listeners.get(boardId);
  if (!set) return;
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  set.forEach((fn) => {
    try {
      fn(payload);
    } catch {
      /* 单个连接断开不影响其他 */
    }
  });
}

/** 订阅某块板的 SSE 推送；返回取消函数 */
export function subscribeStream(boardId: string, fn: (payload: string) => void): () => void {
  if (!store.listeners.has(boardId)) store.listeners.set(boardId, new Set());
  const set = store.listeners.get(boardId)!;
  set.add(fn);
  return () => {
    set.delete(fn);
    if (set.size === 0) store.listeners.delete(boardId);
  };
}
