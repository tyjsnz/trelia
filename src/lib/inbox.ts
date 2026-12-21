// Inbox / Unload 层的纯逻辑，可独立测试
// 设定：「Get it out of your head. Type it or say it. No sorting, no decisions yet.」
// 所以这里刻意不做结构化解析，一行就是一条。

export interface InboxItem {
  id: string;
  text: string;
  area?: string;
  createdAt: number;
}

export const DEFAULT_AREAS = ["Work", "Dreams", "Learning"] as const;

/** 一行一条，过滤空行；不限格式、不猜层级 */
export function captureLines(input: string, now = Date.now()): InboxItem[] {
  return input
    .split(/\r?\n/)
    .map((l, i) => ({ text: l.trim(), i }))
    .filter((x) => x.text.length > 0)
    .map((x, k) => ({
      id: `ib-${now.toString(36)}-${k}-${Math.random().toString(36).slice(2, 6)}`,
      text: x.text,
      createdAt: now + k,
    }));
}

/** 按区域分组，未归类的进 "未归类" */
export function groupByArea(items: InboxItem[]): Array<{ area: string; items: InboxItem[] }> {
  const map = new Map<string, InboxItem[]>();
  for (const it of items) {
    const key = it.area?.trim() || "未归类";
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(it);
  }
  // 未归类放最前，方便先处理
  const rest = [...map.entries()].filter(([k]) => k !== "未归类").sort((a, b) => a[0].localeCompare(b[0]));
  const out: Array<{ area: string; items: InboxItem[] }> = [];
  if (map.has("未归类")) out.push({ area: "未归类", items: map.get("未归类")! });
  for (const [area, list] of rest) out.push({ area, items: list });
  return out;
}

/** 收件箱还压着多少东西（用「脑子旁边的图形」表达负荷） */
export function loadLabel(count: number): string {
  if (count === 0) return "脑子是空的";
  if (count <= 3) return "还行，就这几件";
  if (count <= 8) return "有点满，先倒出来";
  return "装太多了，给它们找个家";
}

/** 区域名合法化 */
export function normalizeArea(a: string): string {
  return a.trim().slice(0, 20);
}
