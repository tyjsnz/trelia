"use client";

import { create } from "zustand";
import { personalKey } from "@/lib/storage";

/**
 * Today / 火焰层。
 * 设定：「A flame means I'm doing this today」——只挑 1~3 件，从各块板收集，
 * 而且「Your flames stay yours. Nobody sees your today.」
 * 所以这一层刻意只存浏览器 localStorage，绝不写进服务端 board.json，
 * 分享链接打开的人看不到你的火焰；服务端 MCP 也读不到。
 */
export interface FlameItem {
  boardId: string;
  nodeId: string;
  text: string;      // 文本快照：任务在别的板上时也能显示
  branch: string;    // 所属分支名，给一点上下文
}

interface FlameDay {
  date: string;      // YYYY-MM-DD（本地时区）
  items: FlameItem[];
  closed: FlameItem[]; // 今天关掉的，用于「到晚上看看今天干了什么」
}

interface FlameStore {
  day: FlameDay;
  history: Array<{ date: string; done: number }>;
  toggle: (item: FlameItem) => "added" | "removed" | "full" | "invalid";
  has: (boardId: string, nodeId: string) => boolean;
  close: (boardId: string, nodeId: string) => void;
  reopen: (boardId: string, nodeId: string) => void;
  clearToday: () => void;
}

const KEY = personalKey("flames:v1");
export const MAX_FLAMES = 3;

function todayStr(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function read(): { day: FlameDay; history: Array<{ date: string; done: number }> } {
  const empty = { day: { date: todayStr(), items: [], closed: [] }, history: [] };
  if (typeof window === "undefined") return empty;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (!raw?.day) return empty;
    // 跨天：把昨天的成果记进历史，火焰清零（Today 就是今天）
    if (raw.day.date !== todayStr()) {
      const history = (raw.history ?? []).concat({ date: raw.day.date, done: raw.day.closed?.length ?? 0 }).slice(-14);
      const day = { date: todayStr(), items: [], closed: [] };
      localStorage.setItem(KEY, JSON.stringify({ day, history }));
      return { day, history };
    }
    return { day: raw.day, history: raw.history ?? [] };
  } catch {
    return empty;
  }
}

function persist(s: { day: FlameDay; history: Array<{ date: string; done: number }> }) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // 隐私模式下只保留本次会话
  }
}

export function sameFlame(a: FlameItem, b: Pick<FlameItem, "boardId" | "nodeId">) {
  return a.boardId === b.boardId && a.nodeId === b.nodeId;
}

export const useFlameStore = create<FlameStore>((set, get) => {
  const init = read();
  return {
    day: init.day,
    history: init.history,

    has: (boardId, nodeId) =>
      get().day.items.some((x) => sameFlame(x, { boardId, nodeId })),

    toggle: (item) => {
      if (!item.nodeId || !item.text?.trim()) return "invalid";
      const s = get();
      const exist = s.day.items.findIndex((x) => sameFlame(x, item));
      let day: FlameDay;
      if (exist >= 0) {
        day = { ...s.day, items: s.day.items.filter((_, i) => i !== exist) };
        set({ day });
        persist({ day, history: s.history });
        return "removed";
      }
      if (s.day.items.length >= MAX_FLAMES) return "full";
      day = { ...s.day, items: [...s.day.items, item] };
      set({ day });
      persist({ day, history: s.history });
      return "added";
    },

    close: (boardId, nodeId) => {
      const s = get();
      const item = s.day.items.find((x) => sameFlame(x, { boardId, nodeId }));
      if (!item) return;
      const day: FlameDay = {
        ...s.day,
        items: s.day.items.filter((x) => !sameFlame(x, item)),
        closed: s.day.closed.some((x) => sameFlame(x, item)) ? s.day.closed : [...s.day.closed, item],
      };
      set({ day });
      persist({ day, history: s.history });
    },

    reopen: (boardId, nodeId) => {
      const s = get();
      const item = s.day.closed.find((x) => sameFlame(x, { boardId, nodeId }));
      if (!item) return;
      const day: FlameDay = {
        ...s.day,
        closed: s.day.closed.filter((x) => !sameFlame(x, item)),
        items: s.day.items.length < MAX_FLAMES ? [...s.day.items, item] : s.day.items,
      };
      set({ day });
      persist({ day, history: s.history });
    },

    clearToday: () => {
      const day: FlameDay = { ...get().day, items: [], closed: [] };
      set({ day });
      persist({ day, history: get().history });
    },
  };
});
