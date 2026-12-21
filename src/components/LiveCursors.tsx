"use client";

import type { Peer } from "@/lib/presence";

/** 其他人的实时光标（坐标是视口归一化值） */
export function LiveCursors({ peers }: { peers: Peer[] }) {
  return (
    <div className="pointer-events-none fixed inset-0 z-[45] overflow-hidden">
      {peers.map((p) => (
        <div
          key={p.clientId}
          className="absolute transition-[left,top] duration-100 ease-linear"
          style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
        >
          <svg viewBox="0 0 14 18" className="h-4 w-3.5 drop-shadow-sm" style={{ color: p.color }} fill="currentColor">
            <path d="M1 1l11 8-5 1-2 5-4-14z" stroke="#fff" strokeWidth="1.1" strokeLinejoin="round" />
          </svg>
          <span
            className="ml-2 inline-block whitespace-nowrap rounded-[4px] px-1.5 py-0.5 text-[10px] font-medium text-white shadow-card"
            style={{ backgroundColor: p.color }}
          >
            {p.name}
          </span>
        </div>
      ))}
    </div>
  );
}

/** 工具栏上的在线小圆点 */
export function PresenceBadge({ peers, connected }: { peers: Peer[]; connected: boolean }) {
  if (!connected && peers.length === 0) return null;
  return (
    <div
      className="flex items-center gap-1 rounded-[5px] border border-line bg-card px-1.5 py-1"
      title={peers.length ? `${peers.map((p) => p.name).join("、")} 正在这块板上` : "实时协作已连接"}
    >
      <span className={`h-[6px] w-[6px] rounded-full ${connected ? "bg-check" : "bg-lineStrong"}`} />
      <span className="hidden text-2xs tabular-nums text-muted sm:inline">{peers.length + 1}</span>
      <div className="hidden items-center -space-x-1 md:flex">
        {peers.slice(0, 3).map((p) => (
          <span key={p.clientId} className="h-3.5 w-3.5 rounded-full border border-card" style={{ backgroundColor: p.color }} title={p.name} />
        ))}
      </div>
    </div>
  );
}
