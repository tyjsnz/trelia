"use client";

import { create } from "zustand";
import { personalKey } from "@/lib/storage";
import {
  captureLines,
  normalizeArea,
  DEFAULT_AREAS,
  type InboxItem,
} from "@/lib/inbox";

/**
 * Inbox：和 Today 一样属于「个人层」，只存浏览器 localStorage。
 * 不写服务端、不随分享链接出去。文案："The brain next to Inbox shows how much you are still carrying."
 */
const KEY = personalKey("inbox:v1");

interface InboxState {
  items: InboxItem[];
  areas: string[];
  add: (text: string) => number;
  addMany: (text: string) => number;
  remove: (id: string) => void;
  setArea: (id: string, area?: string) => void;
  addArea: (name: string) => void;
  clear: () => void;
}

function read(): { items: InboxItem[]; areas: string[] } {
  const fresh = { items: [], areas: [...DEFAULT_AREAS] };
  if (typeof window === "undefined") return fresh;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (!raw) return fresh;
    return {
      items: Array.isArray(raw.items) ? raw.items : [],
      areas: Array.isArray(raw.areas) && raw.areas.length ? raw.areas : [...DEFAULT_AREAS],
    };
  } catch {
    return fresh;
  }
}

function persist(s: { items: InboxItem[]; areas: string[] }) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* 隐私模式下降级为会话内 */
  }
}

export const useInboxStore = create<InboxState>((set, get) => {
  const init = read();
  const save = (items: InboxItem[], areas = get().areas) => {
    set({ items, areas });
    persist({ items, areas });
  };
  return {
    items: init.items,
    areas: init.areas,

    add: (text) => {
      const t = text.trim();
      if (!t) return 0;
      const made = captureLines(t);
      save([...get().items, ...made]);
      return made.length;
    },

    addMany: (text) => {
      const made = captureLines(text);
      if (!made.length) return 0;
      save([...get().items, ...made]);
      return made.length;
    },

    remove: (id) => save(get().items.filter((x) => x.id !== id)),

    setArea: (id, area) =>
      save(get().items.map((x) => (x.id === id ? { ...x, area: area?.trim() || undefined } : x))),

    addArea: (name) => {
      const a = normalizeArea(name);
      if (!a || get().areas.includes(a)) return;
      const areas = [...get().areas, a];
      set({ areas });
      persist({ items: get().items, areas });
    },

    clear: () => save([]),
  };
});
