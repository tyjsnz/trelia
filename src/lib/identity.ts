// 轻量本地身份与权限层（无第三方服务、无数据库）
// 数据落在 .data/identity.json；会话用 HttpOnly cookie。
// 设计原则：不登录也能用（兼容单人本地使用），一旦板被「认领」才启用角色。
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { REQUIRE_LOGIN, ALLOW_SIGNUP, homeBoardId, publicConfig } from "./config";
import { getBoard } from "./boardStore";

export type Role = "owner" | "editor" | "reader" | "anonymous";
export type Scope = "read" | "edit" | "none";
export type Visibility = "open" | "link-read" | "private";

export interface User {
  id: string;
  name: string;
  passHash: string;
  salt: string;
  color: string;
  createdAt: number;
}

export interface AiConnection {
  id: string;
  client: string;
  boardId: string;
  scope: "read" | "edit";
  token: string;
  createdAt: number;
  revokedAt?: number;
}

export interface BoardMeta {
  boardId: string;
  owner: string | null;
  visibility: Visibility;
  members: Record<string, "editor" | "reader">;
  ai: AiConnection[];
}

interface IdentityData {
  users: User[];
  sessions: Record<string, string>; // token -> userId
  boards: Record<string, BoardMeta>;
}

const DATA = path.join(process.cwd(), ".data");
const FILE = path.join(DATA, "identity.json");
const COLORS = ["#2e7d5b", "#b5654a", "#4a6fa5", "#8a63a8", "#a8842c", "#3f7c8c"];

interface Global {
  data: IdentityData;
}
const g = globalThis as unknown as { __pxIdentity?: Global };
if (!g.__pxIdentity) g.__pxIdentity = { data: { users: [], sessions: {}, boards: {} } };
const store = g.__pxIdentity!;

function persist() {
  try {
    fs.mkdirSync(DATA, { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(store.data), "utf-8");
  } catch {
    /* 只读环境下降级为内存 */
  }
}

function load(): IdentityData {
  try {
    if (fs.existsSync(FILE)) {
      const raw = JSON.parse(fs.readFileSync(FILE, "utf-8"));
      if (raw && Array.isArray(raw.users)) {
        store.data = { users: raw.users, sessions: raw.sessions ?? {}, boards: raw.boards ?? {} };
      }
    }
  } catch {
    /* 损坏时保持内存态 */
  }
  return store.data;
}
load();

const nid = (n = 10) => crypto.randomBytes(n).toString("hex").slice(0, n * 2);

function hashPass(pass: string, salt: string): string {
  return crypto.scryptSync(pass, salt, 32).toString("hex");
}

/** 从请求里取当前用户（cookie: px_user=<session token>） */
export function userFromRequest(req: { cookies?: { get?: (k: string) => { value?: string } | undefined }; headers?: Headers }): User | null {
  let token: string | undefined;
  try {
    token = req?.cookies?.get?.("px_user")?.value;
  } catch {
    /* 兼容非 NextRequest */
  }
  if (!token) {
    const raw = req?.headers?.get?.("cookie") ?? "";
    const m = /(?:^|;\s*)px_user=([^;]+)/.exec(raw);
    token = m?.[1];
  }
  if (!token) return null;
  const uid = store.data.sessions[decodeURIComponent(token)];
  return uid ? store.data.users.find((u) => u.id === uid) ?? null : null;
}

export function publicUser(u: User | null) {
  return u ? { id: u.id, name: u.name, color: u.color } : null;
}

export function signUp(name: string, pass: string): { ok: boolean; token?: string; user?: ReturnType<typeof publicUser>; error?: string } {
  if (!ALLOW_SIGNUP) return { ok: false, error: "这台服务器已关闭自助注册，请联系管理员" };
  const n = name.trim().slice(0, 24);
  if (!n || pass.length < 4) return { ok: false, error: "名字不能为空，密码至少 4 位" };
  if (store.data.users.some((u) => u.name.toLowerCase() === n.toLowerCase())) {
    return { ok: false, error: "这个名字已被用了" };
  }
  const salt = nid(8);
  const u: User = {
    id: `u-${nid(6)}`,
    name: n,
    passHash: hashPass(pass, salt),
    salt,
    color: COLORS[store.data.users.length % COLORS.length],
    createdAt: Date.now(),
  };
  store.data.users.push(u);
  const token = nid(16);
  store.data.sessions[token] = u.id;
  ensureHomeBoard(u.id);
  persist();
  return { ok: true, token, user: publicUser(u) };
}

export function signIn(name: string, pass: string): { ok: boolean; token?: string; user?: ReturnType<typeof publicUser>; error?: string } {
  const u = store.data.users.find((x) => x.name.toLowerCase() === name.trim().toLowerCase());
  if (!u || hashPass(pass, u.salt) !== u.passHash) return { ok: false, error: "名字或密码不对" };
  const token = nid(16);
  store.data.sessions[token] = u.id;
  ensureHomeBoard(u.id);
  persist();
  return { ok: true, token, user: publicUser(u) };
}

export function signOut(token?: string) {
  if (token && store.data.sessions[token]) {
    delete store.data.sessions[token];
    persist();
  }
}

// ---------------- 板权限 ----------------

export function blankMeta(boardId: string): BoardMeta {
  return { boardId, owner: null, visibility: "open", members: {}, ai: [] };
}

export function getBoardMeta(boardId: string): BoardMeta {
  const key = /^[a-zA-Z0-9_-]{1,64}$/.test(boardId) ? boardId : "default";
  if (!store.data.boards[key]) store.data.boards[key] = blankMeta(key);
  return store.data.boards[key];
}

export function saveMeta(meta: BoardMeta) {
  store.data.boards[meta.boardId] = meta;
  persist();
}

export function roleFor(boardId: string, user: User | null): Role {
  const m = getBoardMeta(boardId);
  if (!m.owner) return "anonymous";
  if (user && user.id === m.owner) return "owner";
  // 匿名访客不是 reader：可见性完全由 visibility 决定
  if (!user) return "anonymous";
  return m.members[user.id] ?? "reader";
}

/** 团队模式下，未登录一律拒绝；本地模式保持「未认领的板自由读写」 */
export function canRead(boardId: string, user: User | null): boolean {
  if (REQUIRE_LOGIN && !user) return false;
  const m = getBoardMeta(boardId);
  if (!m.owner) return !REQUIRE_LOGIN;
  const r = roleFor(boardId, user);
  if (r === "owner" || r === "editor") return true;
  if (r === "reader") {
    // 被显式邀请的 reader 永远能读
    if (user && m.members[user.id] === "reader") return true;
    // 团队模式下，未受邀的登录用户按可见性走（private 照样挡住）
    if (REQUIRE_LOGIN) return m.visibility !== "private";
    return true;
  }
  return m.visibility !== "private";
}

export function canEdit(boardId: string, user: User | null): boolean {
  if (REQUIRE_LOGIN && !user) return false;
  const m = getBoardMeta(boardId);
  if (!m.owner) return !REQUIRE_LOGIN;
  const r = roleFor(boardId, user);
  if (r === "owner" || r === "editor") return true;
  return false; // 未认领的板已提前放行；reader 永远只读
}

/**
 * 团队模式：确保每个账号有一块私有、已认领的个人板。
 * 关键：除了 identity.json 里的权限元数据，还必须真正创建板数据文件，
 * 否则 /api/board 会 404，前端会一直停在「申请访问」门页上。
 */
export function ensureHomeBoard(userId: string): BoardMeta {
  const id = homeBoardId(userId);
  const m = getBoardMeta(id);
  if (m.owner !== userId) {
    m.owner = userId;
    m.visibility = "private";
    saveMeta(m);
  }
  getBoard(id, true); // 惰性创建（已存在则直接读缓存/磁盘）
  return m;
}

/** 用户能看到的板 ID 列表（团队模式按权限过滤） */
export function boardsForUser(user: User | null): string[] {
  if (REQUIRE_LOGIN && !user) return [];
  const ids = new Set<string>(Object.keys(store.data.boards));
  if (user) ids.add(homeBoardId(user.id));
  return [...ids].filter((id) => canRead(id, user));
}

/** 认领板：把自己设为 owner */
export function claimBoard(boardId: string, user: User, visibility?: Visibility): BoardMeta {
  const m = getBoardMeta(boardId);
  m.owner = user.id;
  // 团队模式下认领一块板，默认只给自己看；想共享再显式改 visibility 或邀请成员
  m.visibility = visibility ?? (REQUIRE_LOGIN ? "private" : m.visibility);
  saveMeta(m);
  return m;
}

export function setVisibility(boardId: string, v: Visibility): BoardMeta {
  const m = getBoardMeta(boardId);
  m.visibility = v;
  saveMeta(m);
  return m;
}

export function setMemberRole(boardId: string, name: string, role: "editor" | "reader" | "none"): BoardMeta {
  const m = getBoardMeta(boardId);
  const u = store.data.users.find((x) => x.name.toLowerCase() === name.trim().toLowerCase());
  if (u) {
    if (role === "none") delete m.members[u.id];
    else m.members[u.id] = role;
    saveMeta(m);
  }
  return m;
}

export function listUsers() {
  return store.data.users.map((u) => ({ id: u.id, name: u.name, color: u.color }));
}

// ---------------- AI 连接（「Access → AI connections」） ----------------

export function createAiConnection(boardId: string, client: string, scope: "read" | "edit"): AiConnection {
  const m = getBoardMeta(boardId);
  const c: AiConnection = {
    id: `ai-${nid(5)}`,
    client: client.slice(0, 40) || "MCP client",
    boardId,
    scope,
    token: `pxk_${nid(16)}`,
    createdAt: Date.now(),
  };
  m.ai.push(c);
  saveMeta(m);
  return c;
}

export function revokeAiConnection(boardId: string, id: string): boolean {
  const m = getBoardMeta(boardId);
  const c = m.ai.find((x) => x.id === id && !x.revokedAt);
  if (!c) return false;
  c.revokedAt = Date.now();
  saveMeta(m);
  return true;
}

export function activeConnections(boardId: string): AiConnection[] {
  return getBoardMeta(boardId).ai.filter((c) => !c.revokedAt);
}

/** 校验 Bearer token；返回该连接的 scope，或 null（未带 token 的本机开发模式） */
export function scopeFromToken(token: string | null, boardId: string): "read" | "edit" | "none" | null {
  if (!token) return null;
  const c = activeConnections(boardId).find((x) => x.token === token);
  return c ? c.scope : "none";
}

export function metaView(boardId: string, user: User | null) {
  const m = getBoardMeta(boardId);
  return {
    boardId,
    owner: m.owner ? publicUser(store.data.users.find((u) => u.id === m.owner) ?? null) : null,
    visibility: m.visibility,
    role: roleFor(boardId, user),
    canRead: canRead(boardId, user),
    canEdit: canEdit(boardId, user),
    members: Object.entries(m.members).map(([uid, role]) => ({
      ...publicUser(store.data.users.find((u) => u.id === uid) ?? null),
      role,
    })),
    ai: activeConnections(boardId).map((c) => ({
      id: c.id, client: c.client, scope: c.scope, createdAt: c.createdAt, token: c.token,
    })),
    users: listUsers(),
    config: publicConfig(),
    homeBoard: user ? homeBoardId(user.id) : null,
  };
}
