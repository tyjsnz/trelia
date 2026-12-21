// 部署模式：决定「不登录能不能用」
//   local（默认）：本机/内网开发，匿名可自由读写，保持原有体验
//   team         ：公网/团队部署，强制登录，每人一块私有板，共享必须显式授权
//
// 用法（Windows PowerShell）：$env:PX_MODE="team"; npm run dev
//      （macOS/Linux）：PX_MODE=team npm run dev
export type AppMode = "local" | "team";

const RAW = (process.env.PX_MODE ?? process.env.NEXT_PUBLIC_PX_MODE ?? "local").trim().toLowerCase();
export const MODE: AppMode = RAW === "team" ? "team" : "local";

/** 是否强制登录 */
export const REQUIRE_LOGIN = MODE === "team";

/**
 * 是否开放自助注册。团队模式下仍默认开启（否则没人能建第一个账号），
 * 部署时可用 PX_ALLOW_SIGNUP=0 关掉，由管理员在 .data/identity.json 里加人。
 */
export const ALLOW_SIGNUP =
  MODE === "local" ? true : (process.env.PX_ALLOW_SIGNUP ?? "1").trim() !== "0";

/** 每人登录后进入的默认板 ID（团队模式） */
export function homeBoardId(userId: string): string {
  return `home-${userId}`;
}

/** 前端用的公开配置 */
export function publicConfig() {
  return {
    mode: MODE,
    requireLogin: REQUIRE_LOGIN,
    allowSignup: ALLOW_SIGNUP,
  };
}
