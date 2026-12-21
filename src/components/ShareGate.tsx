"use client";

/**
 * 分享链接指向未授权/不存在的板时的门页。
 * 团队模式：给出「回到我的板」这个真正能走通的动作；
 * 本机模式：没有账号体系，用「创建自己的板」回默认板。
 */
export function ShareGate({
  boardId,
  reason = "missing",
  homeBoard = null,
}: {
  boardId: string;
  reason?: string;
  homeBoard?: string | null;
}) {
  const privateBoard = reason === "private";
  const teamMode = !!homeBoard;
  const goHome = () => {
    const url = new URL(window.location.href);
    if (homeBoard && boardId !== homeBoard) url.searchParams.set("board", homeBoard);
    else url.searchParams.delete("board");
    window.location.href = url.toString();
  };

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-canvas px-4">
      <div className="px-fade-in w-[360px] max-w-full text-center">
        <div className="font-serif text-[15px] font-semibold tracking-[-0.02em] text-ink">trelia</div>

        <h1 className="mt-10 font-serif text-[26px] leading-tight tracking-[-0.02em] text-ink">
          {privateBoard ? "This board is private." : "This board isn&apos;t shared with you. Yet."}
        </h1>
        <p className="mt-3 text-[12.5px] leading-relaxed text-muted">
          {teamMode ? (
            privateBoard ? (
              <>你已登录，但这块板没有对你开放。<br />请让拥有者在「权限」里邀请你，或回到自己的板。</>
            ) : (
              <>这块板还不存在（或已被删除）。<br />你可以回到自己的板，从一句话重新开始。</>
            )
          ) : privateBoard ? (
            <>登录你的账号，或请拥有者把你加为成员。<br />拿到权限后这块板就会在这里打开。</>
          ) : (
            <>If it isn&apos;t shared with you yet, you can ask the owner for access right after.<br />Or start your own — one thought is enough.</>
          )}
        </p>

        <div className="mt-7 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={goHome}
            className="rounded-[5px] bg-ink px-3.5 py-2 text-[12px] font-medium text-white transition-colors hover:bg-ink/90"
          >
            {teamMode ? "回到我的板" : "创建自己的板"}
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-[5px] border border-line bg-card px-3.5 py-2 text-[12px] font-medium text-soft transition-colors hover:border-lineStrong hover:text-ink"
          >
            {teamMode ? "重新检查权限" : privateBoard ? "刷新" : "Try later"}
          </button>
        </div>

        <p className="mt-8 text-2xs text-muted">
          board <span className="font-mono">{boardId}</span> · a planner that grows with you
        </p>
      </div>
    </div>
  );
}
