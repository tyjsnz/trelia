"use client";

import { create } from "zustand";

/**
 * PIN 锁的客户端状态：只记「哪些卡片锁着」与「本次会话解锁过哪些」。
 * 原文与 PIN 都不放这里：原文加密在服务端 .data/vault/，密钥由 PIN 现场派生。
 * 刷新页面后会话解锁失效，需要重新输 PIN。
 */
interface LockState {
  locked: string[];    // "board:node"
  unlocked: string[];  // 仅内存
  revealed: Record<string, string>; // 仅内存：会话解锁后的明文，绝不写回板上
  setLocked: (boardId: string, ids: string[]) => void;
  markLocked: (boardId: string, nodeId: string) => void;
  markUnlocked: (boardId: string, nodeId: string, text?: string) => void;
  markRemoved: (boardId: string, nodeId: string) => void;
  isLocked: (boardId: string, nodeId: string) => boolean;
  isUnlocked: (boardId: string, nodeId: string) => boolean;
  lockedCount: (boardId: string) => number;
}

const k = (boardId: string, nodeId: string) => `${boardId}:${nodeId}`;

export const useLockStore = create<LockState>((set, get) => ({
  locked: [],
  unlocked: [],
  revealed: {},
  setLocked: (boardId, ids) =>
    set((s) => ({
      locked: [...s.locked.filter((x) => !x.startsWith(`${boardId}:`)), ...ids.map((id) => k(boardId, id))],
    })),
  markLocked: (boardId, nodeId) =>
    set((s) => ({
      locked: s.locked.includes(k(boardId, nodeId)) ? s.locked : [...s.locked, k(boardId, nodeId)],
      unlocked: s.unlocked.filter((x) => x !== k(boardId, nodeId)),
    })),
  markUnlocked: (boardId, nodeId, text) =>
    set((s) => ({
      unlocked: s.unlocked.includes(k(boardId, nodeId)) ? s.unlocked : [...s.unlocked, k(boardId, nodeId)],
      revealed: text === undefined ? s.revealed : { ...s.revealed, [k(boardId, nodeId)]: text },
    })),
  markRemoved: (boardId, nodeId) =>
    set((s) => {
      const key = k(boardId, nodeId);
      const revealed = { ...s.revealed };
      delete revealed[key];
      return { locked: s.locked.filter((x) => x !== key), revealed };
    }),
  isLocked: (boardId, nodeId) => get().locked.includes(k(boardId, nodeId)),
  isUnlocked: (boardId, nodeId) => get().unlocked.includes(k(boardId, nodeId)),
  lockedCount: (boardId) => get().locked.filter((x) => x.startsWith(`${boardId}:`)).length,
}));

export function validPin(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

/** 卡片被锁时板上存的占位符 */
export const MASK = "••••••••";
