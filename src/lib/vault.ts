// 真加密的 PIN 锁：卡片原文用 PIN 派生的 AES-256-GCM 密钥加密后单独存放，
// 板上文件里只剩占位符；PIN 与密钥都不落盘，服务端也无法还原（除非拿到 PIN）。
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const DIR = path.join(process.cwd(), ".data", "vault");

interface VaultRecord {
  boardId: string;
  nodeId: string;
  salt: string;
  iv: string;
  tag: string;
  ciphertext: string;
  createdAt: number;
}

function safe(s: string): string {
  return /^[a-zA-Z0-9_-]{1,64}$/.test(s) ? s : "";
}
function fileFor(boardId: string, nodeId: string): string | null {
  const b = safe(boardId), n = safe(nodeId);
  if (!b || !n) return null;
  return path.join(DIR, `${b}__${n}.json`);
}
function read(rec: string): VaultRecord | null {
  try {
    return JSON.parse(fs.readFileSync(rec, "utf-8"));
  } catch {
    return null;
  }
}
function keyFrom(pin: string, salt: Buffer): Buffer {
  return crypto.scryptSync(pin, salt, 32);
}

export function isSealed(boardId: string, nodeId: string): boolean {
  const f = fileFor(boardId, nodeId);
  return !!f && fs.existsSync(f);
}

/** 列出某块板上被加密的卡片 */
export function sealedNodes(boardId: string): string[] {
  const b = safe(boardId);
  if (!b || !fs.existsSync(DIR)) return [];
  try {
    return fs.readdirSync(DIR)
      .filter((f) => f.startsWith(`${b}__`) && f.endsWith(".json"))
      .map((f) => f.slice(b.length + 2, -5));
  } catch {
    return [];
  }
}

/** 加密并保存；PIN 只用于派生密钥，不写入任何文件 */
export function seal(boardId: string, nodeId: string, text: string, pin: string): boolean {
  const f = fileFor(boardId, nodeId);
  if (!f) return false;
  try {
    fs.mkdirSync(DIR, { recursive: true });
    const salt = crypto.randomBytes(16);
    const iv = crypto.randomBytes(12);
    const key = keyFrom(pin, salt);
    const c = crypto.createCipheriv("aes-256-gcm", key, iv);
    const ciphertext = Buffer.concat([c.update(text, "utf8"), c.final()]);
    const rec: VaultRecord = {
      boardId: safe(boardId), nodeId: safe(nodeId),
      salt: salt.toString("hex"), iv: iv.toString("hex"),
      tag: c.getAuthTag().toString("hex"), ciphertext: ciphertext.toString("hex"),
      createdAt: Date.now(),
    };
    fs.writeFileSync(f, JSON.stringify(rec), "utf-8");
    return true;
  } catch {
    return false;
  }
}

/** 用 PIN 解密；PIN 错或密文被篡改都返回 null */
export function open(boardId: string, nodeId: string, pin: string): string | null {
  const f = fileFor(boardId, nodeId);
  if (!f) return null;
  const rec = read(f);
  if (!rec) return null;
  try {
    const key = keyFrom(pin, Buffer.from(rec.salt, "hex"));
    const d = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(rec.iv, "hex"));
    d.setAuthTag(Buffer.from(rec.tag, "hex"));
    return Buffer.concat([d.update(Buffer.from(rec.ciphertext, "hex")), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/** 永久解锁：删掉密文（不可恢复，但卡片原文已经回到板上） */
export function destroy(boardId: string, nodeId: string): boolean {
  const f = fileFor(boardId, nodeId);
  if (!f || !fs.existsSync(f)) return false;
  try {
    fs.unlinkSync(f);
    return true;
  } catch {
    return false;
  }
}
