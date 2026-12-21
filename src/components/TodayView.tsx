"use client";

import { useMemo } from "react";
import clsx from "clsx";
import { useTreeStore } from "@/store/useTreeStore";
import { useFlameStore, type FlameItem } from "@/store/useFlameStore";
import { suggestSteps, todayHeadline, eveningLine, MAX_FLAMES } from "@/lib/flames";
import { FlameIcon } from "./FlameIcon";
import { modKey, useModLabel } from "@/lib/platform";

function prettyDate(): string {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(new Date());
}

export function TodayView({ boardId }: { boardId: string }) {
  const tree = useTreeStore((s) => s.tree);
  const select = useTreeStore((s) => s.select);
  const setView = useTreeStore((s) => s.setView);
  const toggleDone = useTreeStore((s) => s.toggleDone);
  const day = useFlameStore((s) => s.day);
  const history = useFlameStore((s) => s.history);
  const toggle = useFlameStore((s) => s.toggle);
  const close = useFlameStore((s) => s.close);
  const reopen = useFlameStore((s) => s.reopen);
  const clearToday = useFlameStore((s) => s.clearToday);
  const mod = useModLabel();

  const items = day.items;
  const closed = day.closed;
  const suggestions = useMemo(
    () => suggestSteps(tree, boardId, items.map((x) => ({ boardId: x.boardId, nodeId: x.nodeId }))),
    [tree, boardId, items]
  );

  /** 关掉一件事：Today 里移除，同时把当前板上的那张卡也勾掉 */
  const finish = (item: FlameItem) => {
    close(item.boardId, item.nodeId);
    const node = tree.nodes[item.nodeId];
    if (item.boardId === boardId && node && !node.done) toggleDone(item.nodeId);
  };

  const jump = (item: FlameItem) => {
    if (item.boardId !== boardId) return;
    select(item.nodeId);
    setView("tree");
  };

  const light = (item: FlameItem) => {
    const r = toggle(item);
    if (r === "full") {
      // 满了就给一个轻提示，不弹窗打断
      window.dispatchEvent(new CustomEvent("px:toast", { detail: "今天最多三件事，先关掉一件再点" }));
    }
  };

  const total = items.length + closed.length;
  const pct = total === 0 ? 0 : Math.round((closed.length / total) * 100);

  return (
    <div className="h-full w-full overflow-auto px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-[620px]">
        {/* 头 */}
        <div className="flex items-end justify-between gap-3 border-b border-line pb-4">
          <div>
            <div className="text-2xs uppercase tracking-[0.12em] text-muted">{prettyDate()}</div>
            <h1 className="mt-1 font-serif text-[30px] leading-tight tracking-[-0.03em] text-ink">Today</h1>
          </div>
          <div className="flex items-center gap-1.5 rounded-[5px] border border-line bg-card px-2 py-1 text-2xs text-muted" title="火焰只存在这台浏览器里，不会同步到板，也不会被分享链接看到">
            <svg viewBox="0 0 12 12" className="h-3 w-3">
              <path d="M3 5V4a3 3 0 0 1 6 0v1M2.5 5h7v5h-7z" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
            </svg>
            只有你能看见
          </div>
        </div>

        <p className="mt-5 font-serif text-[17px] leading-relaxed tracking-[-0.01em] text-ink">
          {todayHeadline(items.length)}
        </p>
        <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
          火焰从各块板收集任务，只挑今天要动的几件。团队看得到 Doing，看不到你的 Today。
        </p>

        {/* 进度 */}
        <div className="mt-5 flex items-center gap-2">
          <div className="h-[3px] flex-1 overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-check transition-[width] duration-500 ease-swift" style={{ width: `${pct}%` }} />
          </div>
          <span className="text-2xs tabular-nums text-muted">{closed.length}/{total}</span>
        </div>

        {/* 三个槽位 */}
        <div className="mt-6 flex flex-col gap-2">
          {Array.from({ length: MAX_FLAMES }, (_, i) => {
            const item = items[i];
            if (!item) {
              return (
                <div
                  key={`slot-${i}`}
                  className="flex h-[52px] items-center gap-3 rounded-card border border-dashed border-line bg-card/40 px-3.5 text-[12px] text-muted"
                >
                  <FlameIcon className="text-lineStrong" />
                  <span>{i === items.length ? "空着也没关系，或去下面的候选里点一件" : "留白"}</span>
                </div>
              );
            }
            const node = item.boardId === boardId ? tree.nodes[item.nodeId] : null;
            const text = node?.text ?? item.text;
            const isDone = node?.done ?? false;
            return (
              <div
                key={`${item.boardId}-${item.nodeId}`}
                className="group flex min-h-[52px] items-center gap-3 rounded-card border border-line bg-card px-3.5 py-2.5 shadow-card transition-colors hover:border-lineStrong"
              >
                <button
                  type="button"
                  onClick={() => finish(item)}
                  className={clsx(
                    "flex h-[17px] w-[17px] shrink-0 items-center justify-center rounded-full border transition-colors",
                    isDone ? "border-check bg-check text-white" : "border-lineStrong text-transparent hover:border-check"
                  )}
                  title="关掉它（板上也会勾掉）"
                >
                  <svg viewBox="0 0 12 12" className="h-2.5 w-2.5">
                    <path d="M2.5 6.5l2 2 4.5-4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>

                <div className="min-w-0 flex-1">
                  <div className={clsx("break-words text-[13px] leading-[19px]", isDone ? "text-muted line-through" : "text-ink")}>
                    {text}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-2xs text-muted">
                    {item.branch && <span>{item.branch}</span>}
                    {item.boardId !== boardId && (
                      <span className="rounded-[3px] bg-canvas px-1 font-mono">另一块板</span>
                    )}
                    {item.boardId === boardId && (
                      <button
                        type="button"
                        onClick={() => jump(item)}
                        className="opacity-0 transition-opacity hover:text-ink group-hover:opacity-100"
                      >
                        在树里定位 ↗
                      </button>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => light(item)}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-warm/70 transition-colors hover:bg-warm/10 hover:text-warm"
                  title="熄掉这簇火焰"
                >
                  <FlameIcon lit />
                </button>
              </div>
            );
          })}
        </div>

        {/* 候选：从当前板挑一件 */}
        {suggestions.length > 0 && (
          <section className="mt-9">
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="text-2xs uppercase tracking-[0.1em] text-muted">从这块板挑一件</h2>
              <span className="text-2xs text-muted">点火焰即加入 Today</span>
            </div>
            <div className="flex flex-col">
              {suggestions.map((s) => (
                <div key={s.nodeId} className="group flex items-center gap-2.5 border-b border-line/70 py-2">
                  <span className="min-w-0 flex-1 truncate text-[12.5px] text-soft">{s.text}</span>
                  {s.branch && <span className="shrink-0 text-2xs text-muted">{s.branch}</span>}
                  <button
                    type="button"
                    onClick={() => light({ boardId, nodeId: s.nodeId, text: s.text, branch: s.branch })}
                    disabled={items.length >= MAX_FLAMES}
                    className={clsx(
                      "flex h-6 w-6 shrink-0 items-center justify-center rounded border transition-colors",
                      items.length >= MAX_FLAMES
                        ? "cursor-not-allowed border-line text-muted/40"
                        : "border-line bg-card text-muted hover:border-warm hover:text-warm"
                    )}
                    title="给这件事点火"
                  >
                    <FlameIcon />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 今天已经关掉的 */}
        {closed.length > 0 && (
          <section className="mt-9">
            <h2 className="mb-2 text-2xs uppercase tracking-[0.1em] text-muted">今天关掉的</h2>
            <div className="flex flex-col">
              {closed.map((c) => (
                <div key={`${c.boardId}-${c.nodeId}`} className="flex items-center gap-2.5 border-b border-line/70 py-2">
                  <FlameIcon lit className="shrink-0 text-check" />
                  <span className="min-w-0 flex-1 truncate text-[12.5px] text-muted line-through decoration-lineStrong">
                    {c.boardId === boardId ? tree.nodes[c.nodeId]?.text ?? c.text : c.text}
                  </span>
                  <button
                    type="button"
                    onClick={() => reopen(c.boardId, c.nodeId)}
                    className="shrink-0 text-2xs text-muted opacity-0 transition-opacity hover:text-ink group-hover:opacity-100"
                  >
                    放回 Today
                  </button>
                </div>
              ))}
            </div>
            <p className="mt-3 font-serif text-[14px] text-soft">{eveningLine(closed.length)}</p>
          </section>
        )}

        {/* 这一周 */}
        {history.length > 0 && (
          <section className="mt-9 border-t border-line pt-4">
            <div className="flex items-center justify-between">
              <h2 className="text-2xs uppercase tracking-[0.1em] text-muted">最近几天</h2>
              <button type="button" onClick={clearToday} className="text-2xs text-muted hover:text-ink">
                清空今天
              </button>
            </div>
            <div className="mt-2 flex items-end gap-1.5">
              {history.slice(-7).map((h) => (
                <div key={h.date} className="flex flex-1 flex-col items-center gap-1" title={`${h.date} · 关掉 ${h.done} 件`}>
                  <div
                    className="w-full rounded-[2px] bg-check/50"
                    style={{ height: Math.max(3, Math.min(28, h.done * 8)) }}
                  />
                  <span className="text-[9px] tabular-nums text-muted">{h.date.slice(5)}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        <p className="mt-10 text-2xs text-muted">
          {modKey(mod, "4")} 随时回到 Today · {modKey(mod, "K")} 打开命令面板
        </p>
      </div>
    </div>
  );
}
