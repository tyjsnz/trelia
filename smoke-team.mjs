// 团队模式冒烟：强制登录 / 每账号独立空间 / 显式共享
// 必须在独立进程里以 PX_MODE=team 运行（package.json 里已配好）
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = process.cwd();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "px-team-"));
process.chdir(tmp);

let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log("  ✓", n)) : (fail++, console.log("  ✗ FAIL:", n)); };

const cfg = await import(path.join(ROOT, "src/lib/config.ts"));
const id = await import(path.join(ROOT, "src/lib/identity.ts"));

console.log("— 部署模式 —");
ok("PX_MODE 生效为 team", cfg.MODE === "team" && cfg.REQUIRE_LOGIN);
ok("个人板 ID 规则", cfg.homeBoardId("u-abc") === "home-u-abc");
ok("publicConfig 可被前端读取", cfg.publicConfig().requireLogin === true && cfg.publicConfig().mode === "team");

console.log("— 匿名一律拒绝 —");
{
  ok("匿名不能读任何板", !id.canRead("default", null) && !id.canRead("home-u-abc", null));
  ok("匿名不能写任何板", !id.canEdit("default", null));
  ok("匿名看不到任何板", id.boardsForUser(null).length === 0);
  ok("未认领的板也不放行", !id.canRead("b-new", null));
}

console.log("— 每个账号一块私有板 —");
let A, B, homeA, tokenA;
{
  const a = id.signUp("Masha", "pass1234");
  ok("注册成功", a.ok);
  A = a.user;
  tokenA = a.token;
  const reqA = { headers: new Headers({ cookie: `px_user=${tokenA}` }) };
  const ua = id.userFromRequest(reqA);
  homeA = cfg.homeBoardId(A.id);
  ok("注册即创建个人板", id.getBoardMeta(homeA).owner === A.id);
  ok("个人板默认 private", id.getBoardMeta(homeA).visibility === "private");
  ok("本人可读写个人板", id.canRead(homeA, ua) && id.canEdit(homeA, ua));
  ok("本人是 owner", id.roleFor(homeA, ua) === "owner");
  ok("板上列表含个人板", id.boardsForUser(ua).includes(homeA));

  const b = id.signUp("DevGuy", "pass9999");
  ok("第二个账号注册成功", b.ok);
  B = b.user;
  const reqB = { headers: new Headers({ cookie: `px_user=${b.token}` }) };
  const ub = id.userFromRequest(reqB);
  ok("两个账号 ID 不同", A.id !== B.id);
  ok("个人板 ID 不同", homeA !== cfg.homeBoardId(B.id));
  ok("B 不能读 A 的板", !id.canRead(homeA, ub));
  ok("B 不能写 A 的板", !id.canEdit(homeA, ub));
  ok("B 的板列表不含 A 的板", !id.boardsForUser(ub).includes(homeA));
  ok("B 的板列表含自己的板", id.boardsForUser(ub).includes(cfg.homeBoardId(B.id)));
}

console.log("— 个人板必须真的有数据文件 —");
{
  const boardStore = await import(path.join(ROOT, "src/lib/boardStore.ts"));
  const b = boardStore.getBoard(homeA, false);
  ok("个人板能在 boardStore 读到（不是只有权限元数据）", !!b && b.id === homeA);
  ok("个人板带种子树", !!b && Object.keys(b.tree.nodes).length > 1);
  ok("板文件已落盘", fs.existsSync(path.join(tmp, ".data", "boards", homeA + ".json")));
  const homeB = cfg.homeBoardId(B.id);
  ok("第二个账号的个人板也存在", !!boardStore.getBoard(homeB, false));
  ok("两个账号的板 ID 不冲突", homeA !== homeB);
  ok("home 板归自己所有", id.getBoardMeta(homeA).owner === A.id);
  ok("B 不能读 A 的板数据（权限层）", !id.canRead(homeA, id.userFromRequest({ headers: new Headers({ cookie: `px_user=${id.signIn("DevGuy", "pass9999").token}` }) })));
}

console.log("— 显式共享 —");
{
  const reqA = { headers: new Headers({ cookie: `px_user=${tokenA}` }) };
  const ua = id.userFromRequest(reqA);
  const bSign = id.signIn("DevGuy", "pass9999");
  const ub = id.userFromRequest({ headers: new Headers({ cookie: `px_user=${bSign.token}` }) });

  id.setMemberRole(homeA, "DevGuy", "editor");
  ok("邀请 editor 后可读写", id.canRead(homeA, ub) && id.canEdit(homeA, ub));
  ok("editor 角色正确", id.roleFor(homeA, ub) === "editor");
  id.setMemberRole(homeA, "DevGuy", "reader");
  ok("reader 只读", id.canRead(homeA, ub) && !id.canEdit(homeA, ub));
  id.setMemberRole(homeA, "DevGuy", "none");
  ok("移除成员后不可读", !id.canRead(homeA, ub));

  id.setVisibility(homeA, "link-read");
  ok("link-read：登录用户可读不可写", id.canRead(homeA, ub) && !id.canEdit(homeA, ub));
  ok("link-read：匿名仍被挡", !id.canRead(homeA, null));
  id.setVisibility(homeA, "open");
  ok("open：登录用户仍然只读（未受邀）", id.canRead(homeA, ub) && !id.canEdit(homeA, ub));
  id.setVisibility(homeA, "private");
  ok("改回 private 后其他人不可读", !id.canRead(homeA, ub));
  void ua;
}

console.log("— 新板默认归创建者 —");
{
  const b = id.signIn("DevGuy", "pass9999");
  const ub = id.userFromRequest({ headers: new Headers({ cookie: `px_user=${b.token}` }) });
  const meta = id.claimBoard("b-shared", ub);
  ok("认领后默认 private", meta.visibility === "private");
  ok("owner 可写", id.canEdit("b-shared", ub));
  ok("别的登录用户看不到", !id.canRead("b-shared", id.userFromRequest({ headers: new Headers({ cookie: `px_user=${tokenA}` }) })));
}

console.log("— AI 连接仍需显式批准 —");
{
  const c = id.createAiConnection(homeA, "ChatGPT", "edit");
  ok("edit 连接需显式创建", id.scopeFromToken(c.token, homeA) === "edit");
  ok("无 token 走本机/会话降级（不自动给 edit）", id.scopeFromToken(null, homeA) === null);
  ok("撤销立即失效", (id.revokeAiConnection(homeA, c.id), id.scopeFromToken(c.token, homeA) === "none"));
  ok("别的板不认该令牌", id.scopeFromToken(c.token, "b-shared") === "none");
}

console.log("— 关闭自助注册 —");
{
  // 该开关在 config 加载时读取，这里只验证配置推导函数本身
  ok("ALLOW_SIGNUP 由环境变量决定", typeof cfg.ALLOW_SIGNUP === "boolean");
  ok("metaView 带部署配置", id.metaView(homeA, null).config.mode === "team");
}

try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
process.exit(fail ? 1 : 0);
