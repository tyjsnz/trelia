"use client";

// MCP 连接面板：把 ChatGPT / Claude 连到「这一块」计划板
import { useEffect, useState } from "react";
import clsx from "clsx";
import { buildAgentPrompt } from "@/lib/mcp";
import { MCP_TOOLS } from "@/lib/tools";
import { useDragPanel } from "@/lib/useDragPanel";
import type { AccessMeta } from "@/lib/useIdentity";

interface Props {
  open: boolean;
  onClose: () => void;
  boardId?: string;
}

type Tab = "connect" | "tools" | "test";

export function McpPanel({ open, onClose, boardId = "default" }: Props) {
  const [tab, setTab] = useState<Tab>("connect");
  const [baseUrl, setBaseUrl] = useState("");
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);
  const [connections, setConnections] = useState<AccessMeta["ai"]>([]);
  const [token, setToken] = useState("");
  const { offset, onPointerDown } = useDragPanel();

  useEffect(() => {
    setBaseUrl(window.location.origin);
  }, []);

  useEffect(() => {
    if (!open) return;
    fetch(`/api/access?board=${encodeURIComponent(boardId)}`)
      .then((r) => r.json())
      .then((d) => {
        const list = Array.isArray(d?.ai) ? d.ai : [];
        setConnections(list);
        setToken((cur) => (list.some((c: any) => c.token === cur) ? cur : list[0]?.token ?? ""));
      })
      .catch(() => {});
  }, [open, boardId]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (open) window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);

  if (!open) return null;

  const endpoint = `${baseUrl}/api/mcp?board=${boardId}`;
  const prompt = buildAgentPrompt(baseUrl, boardId);
  const chosen = connections.find((c) => c.token === token);
  const scope = chosen?.scope ?? "本机模式";
  const authArgs = token ? `, "--header", "Authorization: Bearer ${token}"` : "";
  const config = `// claude_desktop_config.json
{
  "mcpServers": {
    "trelia": {
      "command": "npx",
      "args": ["mcp-remote", "${endpoint}"${authArgs}]
    }
  }
}`;

  const runTest = async () => {
    setBusy(true);
    setResult("请求中…");
    try {
      const r = await fetch(`/api/mcp?board=${boardId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          jsonrpc: "2.0", id: 1, method: "tools/call",
          params: { name: "read_plan", arguments: {} },
        }),
      });
      setResult(JSON.stringify(await r.json(), null, 2));
    } catch (e: any) {
      setResult(`失败：${e?.message ?? e}`);
    } finally {
      setBusy(false);
    }
  };

  const copy = (text: string, label = "已复制") => {
    navigator.clipboard?.writeText(text);
    window.dispatchEvent(new CustomEvent("px:toast", { detail: label }));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-ink/20 backdrop-blur-[1px]" onClick={onClose} />
      <div
        className="px-pop flex h-[80vh] w-full max-w-2xl flex-col overflow-hidden rounded-[10px] border border-line bg-card shadow-panel"
        style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}
        onClick={(e) => e.stopPropagation()}
      >
        <header onPointerDown={onPointerDown} className="flex cursor-move select-none items-center justify-between border-b border-line px-4 py-3">
          <div>
            <h2 className="font-serif text-[15px] font-medium tracking-[-0.01em]">连接 AI（MCP）</h2>
            <p className="mt-0.5 text-2xs text-muted">让 ChatGPT / Claude 直接读写这块计划板 · 连接只作用于板 {boardId}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded px-1.5 py-1 text-muted hover:bg-canvas hover:text-ink">✕</button>
        </header>

        <nav className="flex gap-1 border-b border-line px-3 py-2">
          {(["connect", "tools", "test"] as Tab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={clsx(
                "rounded-[4px] px-2 py-1 text-[11.5px] transition-colors",
                tab === t ? "bg-ink text-white" : "text-soft hover:bg-canvas"
              )}
            >
              {t === "connect" ? "连接方法" : t === "tools" ? "工具清单" : "自测"}
            </button>
          ))}
        </nav>

        <div className="min-h-0 flex-1 overflow-auto p-4">
          {tab === "connect" && (
            <div className="flex flex-col gap-4">
              <Field label="MCP 端点（HTTP）" value={endpoint} onCopy={() => copy(endpoint)} />

              <div>
                <p className="mb-1.5 text-[11.5px] font-medium text-soft">连接令牌（在「权限 → AI connections」批准）</p>
                {connections.length ? (
                  <div className="flex items-center gap-1.5">
                    <select
                      value={token}
                      onChange={(e) => setToken(e.target.value)}
                      className="min-w-0 flex-1 rounded-[5px] border border-line bg-card px-2 py-1.5 text-[11.5px] outline-none"
                    >
                      {connections.map((c) => (
                        <option key={c.id} value={c.token}>{c.client} · {c.scope}</option>
                      ))}
                    </select>
                    <span className={clsx("rounded-[3px] px-1.5 py-1 text-2xs", chosen?.scope === "edit" ? "bg-warm/10 text-warm" : "bg-canvas text-muted")}>
                      {scope}
                    </span>
                    <button type="button" onClick={() => copy(token, "已复制令牌")} className="rounded-[5px] border border-line px-2 py-1.5 text-[11px] text-soft hover:text-ink">复制</button>
                  </div>
                ) : (
                  <p className="text-[11.5px] text-muted">
                    暂无批准的连接，当前按本机开发模式（跟随你对这块板的角色）。要显式控制 Read / Edit，去工具栏「权限」里批准一个连接。
                  </p>
                )}
              </div>

              <div>
                <p className="mb-1 text-[11.5px] font-medium text-soft">1. ChatGPT（开发者模式）</p>
                <p className="text-2xs leading-relaxed text-muted">
                  设置 → 连接器 → 添加，填入上面的 URL；若板已认领，需要在 Authorization 里带 Bearer 令牌，或把下面这段发给 ChatGPT。
                </p>
              </div>

              <div>
                <p className="mb-1 text-[11.5px] font-medium text-soft">2. Claude Desktop（stdio 桥接）</p>
                <pre className="overflow-auto rounded-[6px] bg-ink px-3 py-2.5 font-mono text-[11px] leading-[17px] text-white/90">{config}</pre>
                <button type="button" onClick={() => copy(config, "配置已复制")} className="mt-1.5 rounded-[5px] border border-line px-2 py-1 text-[11px] text-soft hover:text-ink">复制配置</button>
              </div>

              <div>
                <p className="mb-1 text-[11.5px] font-medium text-soft">3. 给 AI 的说明（复制发送）</p>
                <pre className="max-h-36 overflow-auto whitespace-pre-wrap rounded-[6px] border border-line bg-canvas/50 px-3 py-2.5 font-mono text-[11px] leading-[17px] text-soft">{prompt}</pre>
                <button type="button" onClick={() => copy(prompt, "说明已复制")} className="mt-1.5 rounded-[5px] border border-line px-2 py-1 text-[11px] text-soft hover:text-ink">复制说明</button>
              </div>

              <p className="border-t border-line pt-2.5 text-2xs leading-relaxed text-muted">
                板数据存在服务端 .data/boards/ 文件里，重启不会丢。本机端点仅供本地使用；公网部署请加 HTTPS 与鉴权。
                Read 是默认，Edit 需要显式批准，改动可在「活动」里看到并撤销。
              </p>
            </div>
          )}

          {tab === "tools" && (
            <ul className="flex flex-col gap-1.5">
              {Object.values(MCP_TOOLS).map((t) => (
                <li key={t.name} className="rounded-card border border-line px-3 py-2">
                  <p className="font-mono text-[11.5px] font-semibold text-ink">{t.name}</p>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{t.description}</p>
                </li>
              ))}
            </ul>
          )}

          {tab === "test" && (
            <div className="flex flex-col gap-2">
              <p className="text-[11.5px] text-muted">调用 read_plan，确认端点与令牌通不通。</p>
              <button type="button" onClick={runTest} disabled={busy} className="w-fit rounded-[5px] bg-ink px-3 py-1.5 text-[11.5px] font-medium text-white hover:bg-ink/90 disabled:opacity-50">
                {busy ? "请求中…" : "调用 read_plan"}
              </button>
              <pre className="max-h-80 overflow-auto rounded-[6px] bg-ink px-3 py-2.5 font-mono text-[11px] leading-[17px] text-white/90">
                {result || "（暂无结果）"}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Field({ label, value, onCopy }: { label: string; value: string; onCopy: () => void }) {
  return (
    <div>
      <p className="mb-1 text-[11.5px] font-medium text-soft">{label}</p>
      <div className="flex gap-1.5">
        <input readOnly value={value} className="min-w-0 flex-1 rounded-[5px] border border-line bg-card px-2 py-1.5 font-mono text-[11px] text-ink" />
        <button type="button" onClick={onCopy} className="rounded-[5px] border border-line px-2 py-1.5 text-[11px] text-soft hover:text-ink">复制</button>
      </div>
    </div>
  );
}
