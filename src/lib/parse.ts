// 粘贴导入：把「一团乱」的文本解析成计划树
// 对应原型的 "Paste the mess. Get a plan."
// 设计原则：宁可猜错也别让用户改格式——能识别的格式越多越好，识别不了就原样落成一行。
import type { TreeState, NodeId } from "./tree";
import { createTree, addChild, toggleDone } from "./tree";

export interface ParseResult {
  state: TreeState;
  /** 识别到的条目数（不含自动生成的根节点） */
  count: number;
  /** 解析过程中用到的策略，便于 UI 给用户一句反馈 */
  strategy: ParseStrategy[];
}

export type ParseStrategy =
  | "markdown-heading"
  | "indent"
  | "bullet"
  | "numbered"
  | "checkbox"
  | "blankline-group"
  | "keyvalue"
  | "plain-lines"
  | "single-line";

// 支持：# 标题、＃全角、以及 "## 1. 标题" / "## 一、标题" 这类 AI 爱写的序号前缀
const HEADING_RE = /^#{1,6}\s+(.*)$/;
const HEADING_LOOSE_RE = /^(?:#{1,6}|＃{1,6})[ \t]*(?:\d+[.)、][ \t]*|[一二三四五六七八九十]+、[ \t]*)?(.+)$/;
const BULLET_RE = /^[\s]*[-*•◦·]\s+(.*)$/;
const NUMBERED_RE = /^[\s]*(?:(\d+)[.)]|[①-⑨])\s*(.*)$/;
const CHECKBOX_RE = /^[\s]*[-*]?\s*\[( |x|X)\]\s+(.*)$/;
const KEYVALUE_RE = /^[\s]*([^\s:：]{1,24})[:：]\s*(.+)$/;

interface RawLine {
  raw: string;
  text: string;
  /** 缩进列数（tab 记为 2 列） */
  indent: number;
  depth: number;
  done?: boolean;
  kind: "heading" | "bullet" | "numbered" | "checkbox" | "plain";
  level?: number; // heading 级别
}

/**
 * 主入口：把任意文本解析成一棵树。
 * @param input 用户粘贴的原文
 * @param rootText 根节点标题；留空则自动从内容推断
 */
export function parseToTree(input: string, rootText?: string): ParseResult {
  const text = input.replace(/\r\n?/g, "\n").trim();
  if (!text) {
    return { state: createTree(rootText || "新计划"), count: 0, strategy: [] };
  }

  const lines = text.split("\n");
  const strategies = new Set<ParseStrategy>();

  // 1) 有 markdown 标题 -> 标题层级即树层级
  if (lines.some((l) => HEADING_RE.test(l))) {
    const r = parseByHeading(lines, rootText);
    if (r && r.count > 0) {
      strategies.add("markdown-heading");
      return { state: r.state, count: r.count, strategy: [...strategies] };
    }
  }

  // 2) 有 checkbox -> 任务清单
  if (lines.some((l) => CHECKBOX_RE.test(l))) {
    const r = parseByCheckbox(lines, rootText);
    strategies.add("checkbox");
    if (r.count > 0) return { state: r.state, count: r.count, strategy: [...strategies] };
  }

  // 3) 有缩进结构 -> 缩进即层级
  const raws = toRawLines(lines);
  if (raws.some((l) => l.indent > 0)) {
    strategies.add("indent");
    return { ...parseByIndent(raws, rootText), strategy: [...strategies, "indent"] };
  }

  // 4) 有项目符号 / 序号 -> 平铺为分支
  if (raws.some((l) => l.kind === "bullet" || l.kind === "numbered")) {
    if (raws.some((l) => l.kind === "bullet")) strategies.add("bullet");
    if (raws.some((l) => l.kind === "numbered")) strategies.add("numbered");
    return { ...parseFlat(raws, rootText), strategy: [...strategies] };
  }

  // 5) 有键值结构（如 AI 回答里的 "价格: xxx"）
  if (raws.length >= 2 && raws.filter((l) => KEYVALUE_RE.test(l.raw)).length >= Math.ceil(raws.length * 0.6)) {
    strategies.add("keyvalue");
    return { ...parseKeyValue(raws, rootText), strategy: [...strategies] };
  }

  // 6) 空行分组 -> 每组一个分支
  if (text.includes("\n\n")) {
    strategies.add("blankline-group");
    const r = parseByBlankLineGroups(text, rootText);
    if (r.count > 0) return { state: r.state, count: r.count, strategy: [...strategies] };
  }

  // 7) 兜底：每行一个分支；只有一行时落成根节点
  strategies.add(raws.length === 1 ? "single-line" : "plain-lines");
  return { ...parseFlat(raws, rootText), strategy: [...strategies] };
}

// ---- 各解析器 ----

interface Head {
  level: number;
  text: string;
  lineIdx: number;
}

function parseByHeading(lines: string[], rootText?: string): ParseResult | null {
  // 收集标题行（含级别与原行号）
  const heads: Head[] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = HEADING_LOOSE_RE.exec(lines[i]);
    if (m) {
      const text = stripBullet(m[1]);
      if (text) heads.push({ level: m[0].match(/^#+/)![0].length, text, lineIdx: i });
    }
  }
  if (heads.length === 0) return null;

  // 根节点：优先用调用方给的；否则取第一个标题。一级标题常被 AI 写成"# 计划"，此时用首个二级标题更贴切
  let root: string;
  let bodyHeads: Head[];
  if (rootText && rootText.trim()) {
    root = rootText.trim();
    bodyHeads = heads;
  } else if (heads[0].level === 1 && heads.length > 1) {
    root = heads[0].text;
    bodyHeads = heads.slice(1);
  } else {
    root = heads[0].text;
    bodyHeads = heads.slice(1);
  }

  let state = createTree(root);
  const stack: { level: number; id: NodeId }[] = [];
  let count = 0;

  const pushNode = (h: Head) => {
    while (stack.length && stack[stack.length - 1].level >= h.level) stack.pop();
    const parentId = stack.length ? stack[stack.length - 1].id : state.rootId;
    const r = addChild(state, parentId, h.text);
    state = r.state;
    stack.push({ level: h.level, id: r.id });
    count++;
    return r.id;
  };

  for (let hi = 0; hi < bodyHeads.length; hi++) {
    const h = bodyHeads[hi];
    const id = pushNode(h);
    // 吸收该标题与下一标题之间的正文行，作为这个标题的子节点
    const end = hi + 1 < bodyHeads.length ? bodyHeads[hi + 1].lineIdx : lines.length;
    for (let i = h.lineIdx + 1; i < end; i++) {
      const raw = lines[i].trim();
      if (!raw) continue;
      if (HEADING_LOOSE_RE.test(raw)) continue;
      const t = stripBullet(raw);
      if (!t || isFillerLine(t)) continue;
      const cm = CHECKBOX_RE.exec(raw);
      const r = addChild(state, id, cm ? cm[2].trim() : t);
      state = r.state;
      if (cm && cm[1].toLowerCase() === "x") state = toggleDone(state, r.id);
      count++;
    }
  }
  return { state, count, strategy: ["markdown-heading"] };
}

// AI 回答里的客套话/说明性文字，不作为计划节点
const FILLER_RE =
  /^(这里(是|有)|以下(是|为)|好的[，,]?|当然[，,]?|希望这|如需|如果还有|有问题(随时|可以)|祝|以上|注[：:]|备注[：:]|说明[：:]|总结[：:]|ps[：:]|p\.s)/i;

function isFillerLine(t: string): boolean {
  return FILLER_RE.test(t);
}

function parseByCheckbox(lines: string[], rootText?: string): ParseResult {
  const raws = toRawLines(lines);
  const root = rootText && rootText.trim() ? rootText.trim() : guessRoot(raws);
  let state = createTree(root);
  const stack: { indent: number; id: NodeId }[] = [];
  let count = 0;

  for (const l of raws) {
    if (!l.text) continue;
    const r = addChildUnder(state, stack, l.indent, l.text);
    state = r.state;
    stack.push({ indent: l.indent, id: r.id });
    count++;
    if (l.done) state = toggleDone(state, r.id);
  }
  return { state, count, strategy: ["checkbox"] };
}

function parseByIndent(raws: RawLine[], rootText?: string): ParseResult {
  const root = rootText && rootText.trim() ? rootText.trim() : guessRoot(raws);
  let state = createTree(root);
  const stack: { indent: number; id: NodeId }[] = [];
  let count = 0;

  // 首行做了根节点，后续行按缩进挂到根下（缩进相同时互为兄弟，而不是串成一条链）
  let first = true;
  for (const l of raws) {
    if (!l.text) continue;
    if (first) { first = false; stack.push({ indent: l.indent, id: state.rootId }); continue; }
    const r = addChildUnder(state, stack, l.indent, l.text);
    state = r.state;
    while (stack.length && stack[stack.length - 1].indent >= l.indent) stack.pop();
    stack.push({ indent: l.indent, id: r.id });
    count++;
  }
  return { state, count, strategy: ["indent"] };
}

function parseFlat(raws: RawLine[], rootText?: string): ParseResult {
  const items = raws.filter((l) => l.kind !== "heading").map((l) => l.text).filter(Boolean);
  // 若第一行是 Markdown 标题，它本身就是目标名；否则取第一行短句作目标
  const headLine = raws.find((l) => l.kind === "heading");
  const root = rootText && rootText.trim()
    ? rootText.trim()
    : headLine
      ? stripBullet(headLine.text) || guessRoot(raws)
      : guessRoot(raws);
  let state = createTree(root);
  for (const t of items) {
    state = addChild(state, state.rootId, t).state;
  }
  return { state, count: items.length, strategy: ["plain-lines"] };
}

function parseKeyValue(raws: RawLine[], rootText?: string): ParseResult {
  const root = rootText && rootText.trim() ? rootText.trim() : guessRoot(raws);
  let state = createTree(root);
  let count = 0;
  for (const l of raws) {
    const m = KEYVALUE_RE.exec(l.raw);
    if (!m) {
      if (l.text) state = addChild(state, state.rootId, l.text).state;
      continue;
    }
    // "镜子与音响: 11月18日前完成" -> 分支「镜子与音响」+ 子节点「11月18日前完成」
    const branch = addChild(state, state.rootId, m[1].trim());
    state = branch.state;
    state = addChild(state, branch.id, m[2].trim()).state;
    count += 2;
  }
  return { state, count, strategy: ["keyvalue"] };
}

function parseByBlankLineGroups(text: string, rootText?: string): ParseResult {
  const groups = text
    .split(/\n\s*\n/)
    .map((g) => g.replace(/\s+$/, "").trim())
    .filter(Boolean);
  const root = rootText && rootText.trim() ? rootText.trim() : stripBullet(groups[0]?.split("\n")[0] ?? "") || "新计划";
  let state = createTree(root);
  let count = 0;

  groups.forEach((g, gi) => {
    const lines = g
      .split("\n")
      .map((s) => stripBullet(s.trim()))
      .filter(Boolean);
    if (lines.length === 0) return;
    // 第一段若首行是前缀标签（目标：等）或很短，才当根节点；否则整段都是内容
    const head = lines[0];
    const isRootFirst = /^(目标|主题|计划|项目|任务)[:：]/i.test(head) || head.length <= 12;
    if (gi === 0 && isRootFirst) {
      for (const sub of lines.slice(1)) {
        state = addChild(state, state.rootId, sub).state;
        count++;
      }
      return;
    }
    // 其余段：首行作分支标题，剩余行作该分支的子节点
    const label = /^(目标|主题|计划|项目|任务)[:：]\s*(.+)$/i.exec(lines[0]);
    const branchText = label ? label[2] : lines[0];
    const b = addChild(state, state.rootId, branchText);
    state = b.state;
    count++;
    for (const sub of lines.slice(1)) {
      state = addChild(state, b.id, sub).state;
      count++;
    }
  });
  return { state, count, strategy: ["blankline-group"] };
}

// ---- 工具 ----

export function toRawLines(lines: string[]): RawLine[] {
  return lines.map((raw) => {
    const indent = leadingIndent(raw);
    const trimmed = raw.trim();

    const cm = CHECKBOX_RE.exec(raw);
    if (cm) {
      return {
        raw,
        text: (cm[2] ?? "").trim(),
        indent,
        depth: 0,
        done: cm[1].toLowerCase() === "x",
        kind: "checkbox",
      };
    }
    const hm = HEADING_RE.exec(raw);
    if (hm) {
      return { raw, text: (hm[1] ?? "").trim(), indent, depth: 0, kind: "heading", level: (hm[0].match(/^#+/) ?? [""])[0].length };
    }
    const bm = BULLET_RE.exec(raw);
    if (bm) {
      return { raw, text: (bm[1] ?? "").trim(), indent, depth: 0, kind: "bullet" };
    }
    const nm = NUMBERED_RE.exec(raw);
    if (nm) {
      return { raw, text: (nm[2] ?? "").trim(), indent, depth: 0, kind: "numbered" };
    }
    return { raw, text: trimmed, indent, depth: 0, kind: "plain" };
  });
}

function leadingIndent(s: string): number {
  let n = 0;
  for (const ch of s) {
    if (ch === " ") n += 1;
    else if (ch === "\t") n += 2;
    else break;
  }
  return n;
}

// 把「缩进列数」映射成层级：用最近一层更小缩进的栈节点做父
function addChildUnder(
  state: TreeState,
  stack: { indent: number; id: NodeId }[],
  indent: number,
  text: string
): { state: TreeState; id: NodeId } {
  while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
  const parentId = stack.length ? stack[stack.length - 1].id : state.rootId;
  return addChild(state, parentId, text);
}

function stripBullet(s: string): string {
  if (typeof s !== "string") return "";
  return s
    .replace(/^[-*•◦·]\s+/, "")
    .replace(/^\d+[.)]\s*/, "")
    .replace(/^[一二三四五六七八九十]+、\s*/, "")
    .replace(/^#+\s*/, "")
    .trim();
}

// 推断根节点标题：取第一行有意义的短句，过长则截断
function guessRoot(raws: RawLine[]): string {
  const first = raws.find((l) => l.text.length > 0);
  if (!first) return "新计划";
  const t = stripBullet(first.text);
  if (!t) return "新计划";
  return t.length > 48 ? t.slice(0, 48) + "…" : t;
}

function countNodes(state: TreeState): number {
  return Object.keys(state.nodes).length;
}

/**
 * 把解析结果并入已有树：新计划作为 root 下的一个分支插入。
 * 用于「已有内容时粘贴」的场景，而不是整树替换。
 */
export function mergeIntoTree(base: TreeState, incoming: TreeState, branchTitle?: string): TreeState {
  const inRoot = incoming.nodes[incoming.rootId];
  // 解析树的根标题直接当新分支名；给了 branchTitle 时以它为准
  const title = (branchTitle || inRoot?.text || "粘贴的计划").trim() || "粘贴的计划";
  const b = addChild(base, base.rootId, title);
  let next = b.state;
  if (!inRoot) return next;

  // 深拷贝：incoming 的节点 id 不能跨树复用，必须在新树里重新生成
  const cloneNode = (id: NodeId, parentId: NodeId) => {
    const n = incoming.nodes[id];
    if (!n) return;
    const c = addChild(next, parentId, n.text);
    next = c.state;
    if (n.done) next = toggleDone(next, c.id);
    for (const cid of n.childIds) cloneNode(cid, c.id);
  };
  for (const cid of inRoot.childIds) cloneNode(cid, b.id);
  return next;
}

/** 供 UI 判断：是否看起来像 AI 回答（用于给出更贴合的提示） */
export function looksLikeAiAnswer(text: string): boolean {
  const signals = [/^#{1,3}\s/m, /^\d+\.\s+\*\*/m, /这里(是|有)/, /以下是/, /希望这(些|个)/, /如需|如果还有/];
  return signals.filter((re) => re.test(text)).length >= 2;
}


/** 只做预览：返回识别到的节点数与所用策略，不改动树 */
export function previewParse(text: string): { kind: string; count: number } {
  // 2026-12-19 isFillerLine / detectKind 都吃原始字符串，不必先转 RawLine（原写法类型不匹配）
  const cleaned = text.split(/\r?\n/).filter((l) => !isFillerLine(l));
  if (cleaned.length === 0) return { kind: "空", count: 0 };
  try {
    const parsed = parseToTree(text);
    const kind = detectKind(cleaned);
    return { kind, count: parsed.count };
  } catch {
    return { kind: "解析失败", count: 0 };
  }
}

function detectKind(lines: string[]): string {
  if (lines.some((l) => /^#{1,6}\s+/.test(l))) return "Markdown 标题";
  if (lines.some((l) => /^\s*[-*+]\s\[[ xX]\]/.test(l))) return "复选框";
  if (lines.some((l) => /^\s*([-*+]|\d+[.)])\s+/.test(l))) return "项目符号 / 序号";
  if (lines.some((l) => /^\s+/.test(l))) return "缩进层级";
  if (lines.some((l) => /^[^：:\s]{1,12}\s*[：:]\s*\S+/.test(l))) return "键值";
  return "每行一条";
}
