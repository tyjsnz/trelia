"use client";

import { useState, useEffect } from "react";
import { useTreeStore } from "@/store/useTreeStore";
import { TreeCanvas } from "@/components/TreeCanvas";
import { ListView } from "@/components/ListView";
import { BoardView } from "@/components/BoardView";
import { Toolbar } from "@/components/Toolbar";
import { KeyHints } from "@/components/KeyHints";
import { McpPanel } from "@/components/McpPanel";
import { CommandPalette } from "@/components/CommandPalette";
import { EmptyHint } from "@/components/EmptyHint";
import { PasteModal } from "@/components/PasteModal";
import { ShareGate } from "@/components/ShareGate";
import { TodayView } from "@/components/TodayView";
import { Toaster } from "@/components/Toaster";
import { InboxView } from "@/components/InboxView";
import { ActivityPanel } from "@/components/ActivityPanel";
import { PinModal } from "@/components/PinModal";
import { AccessPanel } from "@/components/AccessPanel";
import { MobileNav } from "@/components/MobileNav";
import { LiveCursors } from "@/components/LiveCursors";
import { LoginGate } from "@/components/LoginGate";
import { useBoardSync } from "@/lib/useBoardSync";
import { useHotkeys } from "@/lib/useHotkeys";
import { useRealtime } from "@/lib/useRealtime";
import { useVaultSync } from "@/lib/useVaultSync";
import { useIdentity } from "@/lib/useIdentity";

/**
 * 只负责「确定当前是哪块板」+ 登录门。
 * 在 boardId 解析出来之前，绝不挂载任何同步 hooks —— 否则团队模式下
 * 会用初始的 "default" 去请求 /api/presence 和 /api/board，刷出 401/404。
 */
export default function Home() {
  const [boardId, setBoardId] = useState<string | null>(null);
  const [homeBoard, setHomeBoard] = useState<string | null>(null);
  const { user, config } = useIdentity(boardId ?? "default");

  useEffect(() => {
    const p = new URLSearchParams(window.location.search).get("board");
    fetch("/api/auth")
      .then((r) => r.json())
      .then((d) => {
        setHomeBoard(d?.homeBoard ?? null);
        const target = p && /^[a-zA-Z0-9_-]{1,64}$/.test(p)
          ? p
          : (d?.config?.requireLogin && d?.homeBoard ? d.homeBoard : "default");
        setBoardId(target);
      })
      .catch(() => setBoardId(p && /^[a-zA-Z0-9_-]{1,64}$/.test(p) ? p : "default"));
  }, []);

  if (config?.requireLogin && !user) return <LoginGate boardId={boardId ?? "default"} />;
  if (!boardId) {
    return <div className="flex h-screen w-screen items-center justify-center bg-canvas text-2xs text-muted">正在打开计划…</div>;
  }

  return <Workspace boardId={boardId} homeBoard={homeBoard} />;
}

/** 所有同步 hooks 都在这里，boardId 一定是确定值 */
function Workspace({ boardId, homeBoard }: { boardId: string; homeBoard: string | null }) {
  const view = useTreeStore((s) => s.view);
  const [mcpOpen, setMcpOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [noAccess, setNoAccess] = useState<string | null>(null);
  const [activityOpen, setActivityOpen] = useState(false);
  const [accessOpen, setAccessOpen] = useState(false);

  useBoardSync(boardId);
  useHotkeys();
  useVaultSync(boardId, noAccess === null);
  const { peers, connected } = useRealtime(boardId, noAccess === null);

  useEffect(() => {
    const open = () => setPaletteOpen(true);
    const paste = () => setPasteOpen(true);
    const gate = (e: Event) => setNoAccess(String((e as CustomEvent).detail?.reason ?? "missing"));
    const activity = () => setActivityOpen(true);
    const needLogin = () => setNoAccess(null);
    const access = () => setAccessOpen(true);
    window.addEventListener("px:palette", open);
    window.addEventListener("px:paste", paste);
    window.addEventListener("px:no-access", gate);
    window.addEventListener("px:activity", activity);
    window.addEventListener("px:access", access);
    window.addEventListener("px:need-login", needLogin);
    return () => {
      window.removeEventListener("px:palette", open);
      window.removeEventListener("px:paste", paste);
      window.removeEventListener("px:no-access", gate);
      window.removeEventListener("px:activity", activity);
      window.removeEventListener("px:access", access);
      window.removeEventListener("px:need-login", needLogin);
    };
  }, []);

  return (
    <LoginGate boardId={boardId}>
      <main className="relative flex h-screen flex-col overflow-hidden bg-canvas text-ink">
        <Toolbar onOpenMcp={() => setMcpOpen(true)} boardId={boardId} presence={{ peers, connected }} />
        <div className="relative flex-1 overflow-hidden">
          {view === "tree" && (
            <>
              <TreeCanvas />
              <EmptyHint />
            </>
          )}
          {view === "list" && <ListView />}
          {view === "board" && <BoardView />}
          {view === "today" && <TodayView boardId={boardId} />}
          {view === "inbox" && <InboxView boardId={boardId} />}
        </div>
        <KeyHints />
        <MobileNav />
        <McpPanel open={mcpOpen} onClose={() => setMcpOpen(false)} boardId={boardId} />
        <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} boardId={boardId} />
        {pasteOpen && <PasteModal onClose={() => setPasteOpen(false)} />}
        {noAccess !== null && <ShareGate boardId={boardId} reason={noAccess} homeBoard={homeBoard} />}
        <ActivityPanel open={activityOpen} onClose={() => setActivityOpen(false)} boardId={boardId} />
        <AccessPanel open={accessOpen} onClose={() => setAccessOpen(false)} boardId={boardId} />
        <LiveCursors peers={peers} />
        <PinModal />
        <Toaster />
      </main>
    </LoginGate>
  );
}
