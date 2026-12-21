// 服务端计划板：按 boardId 分别存到 .data/boards/{id}.json
// 设计上「一个链接 = 一块板」：连接/权限都限定在选中的板上。
// Next.js dev 会热更新重新求值模块，所以缓存挂在 globalThis 上。
import fs from "node:fs";
import path from "node:path";
import type { TreeState } from "./tree";
import { createTree } from "./tree";
import { seedTree } from "./seed";
import { summarizeDiff, type ActivityEntry } from "./diffTree";

export interface BoardRecord {
  id: string;
  tree: TreeState;
  updatedAt: number;
  source: "browser" | "mcp" | "init" | "share";
  title: string;
}

interface BoardGlobal {
  cache: Map<string, BoardRecord>;
  // 每次 AI 改动前的快照，用于「撤销 AI 最近一次改动」
  prevAi: Map<string, TreeState>;
  // 每块板的活动历史（谁改了什么）
  activity: Map<string, ActivityEntry[]>;
  listeners: Set<(id: string) => void>;
}

const g = globalThis as unknown as { __treliaBoards?: BoardGlobal };
if (!g.__treliaBoards) {
  g.__treliaBoards = { cache: new Map(), prevAi: new Map(), activity: new Map(), listeners: new Set() };
}
const store = g.__treliaBoards!;

const DATA_DIR = path.join(process.cwd(), ".data", "boards");
export const DEFAULT_BOARD = "default";

/** 只允许安全字符，避免路径穿越 */
export function safeBoardId(id: unknown): string {
  const s = typeof id === "string" ? id.trim() : "";
  return /^[a-zA-Z0-9_-]{1,64}$/.test(s) ? s : DEFAULT_BOARD;
}

function fileFor(id: string) {
  return path.join(DATA_DIR, `${safeBoardId(id)}.json`);
}

function activityFileFor(id: string) {
  return path.join(DATA_DIR, `${safeBoardId(id)}.activity.json`);
}

function readActivity(id: string): ActivityEntry[] {
  if (store.activity.has(id)) return store.activity.get(id)!;
  let list: ActivityEntry[] = [];
  try {
    const p = activityFileFor(id);
    if (fs.existsSync(p)) {
      const raw = JSON.parse(fs.readFileSync(p, "utf-8"));
      if (Array.isArray(raw)) list = raw;
    }
  } catch {
    list = [];
  }
  store.activity.set(id, list);
  return list;
}

/** 最近 limit 条活动（新→旧） */
export function getActivity(id: string = DEFAULT_BOARD, limit = 60): ActivityEntry[] {
  return readActivity(safeBoardId(id)).slice(-limit).reverse();
}

function appendActivity(id: string, entries: ActivityEntry[]) {
  if (!entries.length) return;
  const cur = readActivity(id);
  const next = [...cur, ...entries].slice(-200); // 每板最多留 200 条
  store.activity.set(id, next);
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(activityFileFor(id), JSON.stringify(next), "utf-8");
  } catch {
    /* 只读环境下降级为内存 */
  }
}

function readFromDisk(id: string): BoardRecord | null {
  try {
    const p = fileFor(id);
    if (!fs.existsSync(p)) return null;
    const raw = JSON.parse(fs.readFileSync(p, "utf-8"));
    if (!raw?.tree?.rootId || typeof raw.tree.nodes !== "object") return null;
    return {
      id: safeBoardId(id),
      tree: raw.tree,
      updatedAt: raw.updatedAt ?? Date.now(),
      source: raw.source ?? "init",
      title: raw.title ?? "",
    };
  } catch {
    return null;
  }
}

function writeToDisk(rec: BoardRecord) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(fileFor(rec.id), JSON.stringify(rec), "utf-8");
  } catch {
    // 只读环境下降级为纯内存，不影响本次会话
  }
}

/** 取板。createIfMissing=false 时，不存在返回 null（分享门页用） */
export function getBoard(
  id: string = DEFAULT_BOARD,
  createIfMissing = true
): BoardRecord | null {
  const key = safeBoardId(id);
  const hit = store.cache.get(key);
  if (hit) return hit;

  const disk = readFromDisk(key);
  if (disk) {
    store.cache.set(key, disk);
    return disk;
  }
  if (!createIfMissing) return null;

  const rec: BoardRecord = {
    id: key,
    tree: seedTree(),
    updatedAt: Date.now(),
    source: "init",
    title: "",
  };
  store.cache.set(key, rec);
  writeToDisk(rec);
  return rec;
}

export function updateBoard(
  tree: TreeState,
  source: "browser" | "mcp" | "share" = "mcp",
  id: string = DEFAULT_BOARD
): BoardRecord {
  const key = safeBoardId(id);
  const prev = store.cache.get(key) ?? getBoard(key, false);
  // AI 改动前留一份快照，供 undo_last_ai_change 回滚
  if (source === "mcp" && prev?.tree) store.prevAi.set(key, prev.tree);
  // 记录「谁改了什么」；浏览器常规心跳推送不产生重复条目
  const entries = summarizeDiff(prev?.tree ?? null, tree, source);
  appendActivity(key, entries);

  const rec: BoardRecord = {
    id: key,
    tree,
    updatedAt: Date.now(),
    source,
    title: "",
  };
  store.cache.set(key, rec);
  writeToDisk(rec);
  store.listeners.forEach((fn) => {
    try {
      fn(key);
    } catch {
      /* 忽略单个监听错误 */
    }
  });
  return rec;
}

/** 用当前树创建一个可分享的新板（返回短 id） */
export function createBoard(tree: TreeState, title = ""): BoardRecord {
  const id = `b-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const rec: BoardRecord = { id, tree, updatedAt: Date.now(), source: "share", title };
  store.cache.set(id, rec);
  writeToDisk(rec);
  return rec;
}

/** 撤销 AI 最近一次改动 */
export function undoLastAiChange(id: string = DEFAULT_BOARD): BoardRecord | null {
  const key = safeBoardId(id);
  const prev = store.prevAi.get(key);
  if (!prev) return null;
  store.prevAi.delete(key);
  const rec = updateBoard(prev, "browser", key);
  appendActivity(key, [{ id: `ac-undo-${Date.now()}`, at: Date.now(), source: "browser", kind: "collapse-tree", text: "撤销了 AI 最近一次改动" }]);
  return rec;
}

export function hasAiChange(id: string = DEFAULT_BOARD): boolean {
  return store.prevAi.has(safeBoardId(id));
}

export function listBoards(): Array<{ id: string; title: string; updatedAt: number }> {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    return fs
      .readdirSync(DATA_DIR)
      .filter((f) => f.endsWith(".json"))
      .map((f) => {
        const r = readFromDisk(f.replace(/\.json$/, ""));
        return r ? { id: r.id, title: r.title || r.tree.nodes[r.tree.rootId]?.text || "", updatedAt: r.updatedAt } : null;
      })
      .filter(Boolean)
      .sort((a, b) => (b!.updatedAt ?? 0) - (a!.updatedAt ?? 0)) as Array<{ id: string; title: string; updatedAt: number }>;
  } catch {
    return [];
  }
}

export function subscribe(fn: (id: string) => void) {
  store.listeners.add(fn);
  return () => store.listeners.delete(fn);
}

export function ensureTree(id: string = DEFAULT_BOARD): TreeState {
  return getBoard(id)?.tree ?? createTree("Untitled plan");
}
