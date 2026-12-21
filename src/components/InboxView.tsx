"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { useInboxStore } from "@/store/useInboxStore";
import { useTreeStore } from "@/store/useTreeStore";
import { groupByArea, loadLabel, normalizeArea } from "@/lib/inbox";
import { addChild, updateText } from "@/lib/tree";
import { currentBoardId } from "@/lib/currentBoard";
import { FlameIcon } from "./FlameIcon";

interface BoardLite {
  id: string;
  title: string;
  updatedAt: number;
}

function timeAgo(t: number): string {
  const d = Date.now() - t;
  if (d < 60_000) return "刚刚";
  if (d < 3_600_000) return `${Math.floor(d / 60_000)} 分钟前`;
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)} 小时前`;
  return `${Math.floor(d / 86_400_000)} 天前`;
}

export function InboxView({ boardId }: { boardId: string }) {
  const items = useInboxStore((s) => s.items);
  const areas = useInboxStore((s) => s.areas);
  const addMany = useInboxStore((s) => s.addMany);
  const remove = useInboxStore((s) => s.remove);
  const setArea = useInboxStore((s) => s.setArea);
  const addArea = useInboxStore((s) => s.addArea);
  const clear = useInboxStore((s) => s.clear);
  const [draft, setDraft] = useState("");
  const [newArea, setNewArea] = useState("");
  const [boards, setBoards] = useState<BoardLite[]>([]);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const groups = useMemo(() => groupByArea(items), [items]);

  useEffect(() => {
    fetch("/api/boards")
      .then((r) => r.json())
      .then((d) => setBoards(Array.isArray(d?.boards) ? d.boards : []))
      .catch(() => {});
  }, [boardId]);

  // 命令面板的「快速收集」会派发这个事件
  useEffect(() => {
    const h = () => {
      useTreeStore.getState().setView("inbox");
      setTimeout(() => inputRef.current?.focus(), 30);
    };
    window.addEventListener("px:inbox-quick", h);
    return () => window.removeEventListener("px:inbox-quick", h);
  }, []);

  const submit = () => {
    const n = addMany(draft);
    if (n > 0) {
      setDraft("");
      window.dispatchEvent(new CustomEvent("px:toast", { detail: `收了 ${n} 条 · 先不做决定` }));
    }
  };

  /** Give it a home：一条想法落到板上，从 Inbox 移除。Nothing is copied. Nothing is lost. */
  const sendToBoard = (id: string, text: string) => {
    const s = useTreeStore.getState();
    const parent = s.selectedId && s.tree.nodes[s.selectedId] && s.selectedId !== s.tree.rootId
      ? s.selectedId
      : s.tree.rootId;
    const r = addChild(s.tree, parent, text);
    useTreeStore.setState({ tree: r.state, selectedId: r.id });
    remove(id);
    const where = parent === s.tree.rootId ? "作为新分支" : "挂在选中节点下";
    window.dispatchEvent(new CustomEvent("px:toast", { detail: `已送到板上（${where}）` }));
  };

  const switchBoard = (id: string) => {
    const url = new URL(window.location.href);
    if (id === "default") url.searchParams.delete("board");
    else url.searchParams.set("board", id);
    window.location.href = url.toString();
  };

  return (
    <div className="h-full w-full overflow-auto px-4 py-8 sm:px-8">
      <div className="mx-auto grid max-w-[900px] grid-cols-1 gap-8 lg:grid-cols-[1fr_220px]">
        {/* 主区 */}
        <div className="min-w-0">
          <div className="border-b border-line pb-4">
            <div className="text-2xs uppercase tracking-[0.12em] text-muted">Unload</div>
            <h1 className="mt-1 font-serif text-[30px] leading-tight tracking-[-0.03em] text-ink">Inbox</h1>
          </div>

          <p className="mt-5 font-serif text-[17px] leading-relaxed tracking-[-0.01em] text-ink">
            Get it out of your head.
          </p>
          <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
            想到什么就写什么，一行一条。先不分、不排序、不做决定——那是下一步的事。
          </p>

          {/* 快速倾倒 */}
          <div className="mt-5 rounded-card border border-line bg-card px-3 py-2.5 shadow-card transition-colors focus-within:border-lineStrong">
            <textarea
              ref={inputRef}
              rows={2}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  submit();
                }
              }}
              placeholder="写点什么…（Enter 收进 Inbox，Shift+Enter 换行，整段粘贴也行）"
              className="w-full resize-none bg-transparent text-[13px] leading-[20px] text-ink outline-none placeholder:text-muted/80"
            />
            <div className="flex items-center justify-between border-t border-line/70 pt-2">
              <span className="text-2xs text-muted">{loadLabel(items.length)} · {items.length} 条</span>
              <button
                type="button"
                onClick={submit}
                disabled={!draft.trim()}
                className={clsx(
                  "rounded-[5px] px-2.5 py-1 text-[11.5px] font-medium transition-colors",
                  draft.trim() ? "bg-ink text-white hover:bg-ink/90" : "cursor-not-allowed bg-line text-muted"
                )}
              >
                收进来
              </button>
            </div>
          </div>

          {/* 分组 */}
          <section className="mt-7">
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="text-2xs uppercase tracking-[0.1em] text-muted">Give it a home</h2>
              {items.length > 0 && (
                <button type="button" onClick={clear} className="text-2xs text-muted hover:text-ink">
                  清空
                </button>
              )}
            </div>

            {groups.length === 0 && (
              <div className="rounded-card border border-dashed border-line bg-card/40 px-4 py-8 text-center text-[12px] text-muted">
                空着挺好。想起来了再写一笔。
              </div>
            )}

            <div className="flex flex-col gap-5">
              {groups.map((g) => (
                <div key={g.area}>
                  <div className="mb-1.5 flex items-center gap-2">
                    <span className="text-[11px] font-medium text-soft">{g.area}</span>
                    <span className="text-2xs tabular-nums text-muted">{g.items.length}</span>
                    <div className="h-px flex-1 bg-line" />
                  </div>
                  <div className="flex flex-col">
                    {g.items.map((it) => (
                      <div key={it.id} className="group flex items-center gap-2 border-b border-line/70 py-2">
                        <span className="min-w-0 flex-1 break-words text-[12.5px] leading-[18px] text-ink">{it.text}</span>
                        <span className="hidden shrink-0 text-2xs text-muted sm:inline">{timeAgo(it.createdAt)}</span>

                        {/* 给一个家 */}
                        <select
                          value={it.area ?? ""}
                          onChange={(e) => setArea(it.id, e.target.value)}
                          className="shrink-0 rounded-[4px] border border-line bg-card px-1 py-0.5 text-[10.5px] text-soft outline-none hover:border-lineStrong"
                          title="归入一个区域"
                        >
                          <option value="">未归类</option>
                          {areas.map((a) => (
                            <option key={a} value={a}>{a}</option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => sendToBoard(it.id, it.text)}
                          className="shrink-0 rounded-[4px] border border-line bg-card px-1.5 py-1 text-[10.5px] text-muted opacity-0 transition-all hover:border-lineStrong hover:text-ink group-hover:opacity-100"
                          title="送到当前板上（成为分支或步骤），并从 Inbox 移除"
                        >
                          送到板上 ↗
                        </button>
                        <button
                          type="button"
                          onClick={() => remove(it.id)}
                          className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted opacity-0 transition-all hover:bg-warm/10 hover:text-warm group-hover:opacity-100"
                          title="丢掉这条"
                        >
                          <svg viewBox="0 0 12 12" className="h-3 w-3">
                            <path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                          </svg>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* 自定义区域 */}
            <div className="mt-4 flex items-center gap-2">
              <input
                value={newArea}
                onChange={(e) => setNewArea(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    const a = normalizeArea(newArea);
                    if (a) addArea(a);
                    setNewArea("");
                  }
                }}
                placeholder="新建区域…"
                className="w-40 rounded-[5px] border border-line bg-card px-2 py-1 text-[11.5px] text-ink outline-none focus:border-lineStrong"
              />
              <span className="text-2xs text-muted">Work · Dreams · Learning，或者你自己的叫法</span>
            </div>
          </section>
        </div>

        {/* 右栏：快速板切换器 */}
        <aside className="lg:pt-[76px]">
          <div className="rounded-card border border-line bg-card p-3 shadow-card">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-2xs uppercase tracking-[0.1em] text-muted">Boards</h2>
              <span className="text-2xs tabular-nums text-muted">{boards.length}</span>
            </div>
            <div className="flex flex-col gap-0.5">
              <button
                type="button"
                onClick={() => switchBoard("default")}
                className={clsx(
                  "flex items-center justify-between rounded-[4px] px-2 py-1.5 text-left text-[11.5px] transition-colors",
                  boardId === "default" ? "bg-ink/[0.06] text-ink" : "text-soft hover:bg-canvas"
                )}
              >
                <span className="truncate">我的默认板</span>
                {boardId === "default" && <span className="text-2xs text-muted">当前</span>}
              </button>
              {boards
                .filter((b) => b.id !== "default")
                .slice(0, 12)
                .map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => switchBoard(b.id)}
                    className={clsx(
                      "flex items-center justify-between rounded-[4px] px-2 py-1.5 text-left text-[11.5px] transition-colors",
                      boardId === b.id ? "bg-ink/[0.06] text-ink" : "text-soft hover:bg-canvas"
                    )}
                    title={b.id}
                  >
                    <span className="truncate">{b.title || b.id}</span>
                    {boardId === b.id && <span className="text-2xs text-muted">当前</span>}
                  </button>
                ))}
              {boards.length === 0 && (
                <div className="px-2 py-2 text-2xs text-muted">还没有其他板。工具栏「分享」会创建一块。</div>
              )}
            </div>
            <p className="mt-3 border-t border-line pt-2 text-2xs leading-relaxed text-muted">
              这里叫 quick board picker：不用离开 Inbox 就能换上下文。
            </p>
          </div>

          <div className="mt-3 rounded-card border border-line bg-card/60 p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-soft">
              <FlameIcon lit className="text-warm" />
              Unload → Home → Today
            </div>
            <p className="mt-1.5 text-2xs leading-relaxed text-muted">
              先倒出来，再给每条一个家，最后只点 1–3 簇火焰。不用在周日重建整套系统。
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
