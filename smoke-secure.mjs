// 安全与协作层冒烟：身份权限 / AI 连接授权 / AES-GCM 保险箱 / MCP scope
// 在临时目录运行，绝不碰项目自己的 .data
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = process.cwd();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "px-secure-"));
process.chdir(tmp);

let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log("  ✓", n)) : (fail++, console.log("  ✗ FAIL:", n)); };

const identity = await import(path.join(ROOT, "src/lib/identity.ts"));
const { signUp, signIn, signOut, userFromRequest, roleFor,
  canRead, canEdit, claimBoard, setVisibility, setMemberRole,
  createAiConnection, revokeAiConnection, activeConnections, scopeFromToken, metaView } = identity;
const vault = await import(path.join(ROOT, "src/lib/vault.ts"));
const mcp = await import(path.join(ROOT, "src/lib/mcp.ts"));

console.log("— 身份与权限 —");
{
  ok("注册校验", !signUp("", "1234").ok && !signUp("A", "123").ok);
  const a = signUp("Masha", "pass1234");
  ok("注册成功并有 token", a.ok && !!a.token && a.user?.name === "Masha");
  ok("重名被拒", !signUp("masha", "pass1234").ok);
  ok("登录错误密码被拒", !signIn("Masha", "wrong").ok);
  const b = signIn("Masha", "pass1234");
  ok("登录成功", b.ok && !!b.token);
  const u = { ...a.user, passHash: "", salt: "", createdAt: 0 };
  const fakeReq = { headers: new Headers({ cookie: `px_user=${a.token}` }) };
  ok("从 cookie 取到用户", userFromRequest(fakeReq)?.name === "Masha");
  ok("无 cookie 为匿名", userFromRequest({ headers: new Headers() }) === null);

  const board = "b-team";
  ok("未认领板：匿名可读写", canRead(board, null) && canEdit(board, null));
  claimBoard(board, userFromRequest(fakeReq));
  ok("认领后角色", roleFor(board, userFromRequest(fakeReq)) === "owner");
  ok("认领后匿名不能写", !canEdit(board, null));
  ok("认领后匿名可读（默认 open）", canRead(board, null));
  setVisibility(board, "private");
  ok("private 下匿名不可读", !canRead(board, null));
  setVisibility(board, "link-read");
  ok("link-read 下匿名可读不可写", canRead(board, null) && !canEdit(board, null));

  const c = signUp("DevGuy", "pass9999");
  const dev = c.user;
  const devReq = { headers: new Headers({ cookie: `px_user=${c.token}` }) };
  const devUser = userFromRequest(devReq);
  ok("未邀请成员是 reader", roleFor(board, devUser) === "reader");
  setMemberRole(board, "DevGuy", "editor");
  ok("设为 editor 可写", roleFor(board, devUser) === "editor" && canEdit(board, devUser));
  setMemberRole(board, "DevGuy", "none");
  ok("移除后变回 reader", roleFor(board, devUser) === "reader" && !canEdit(board, devUser));

  const view = metaView(board, userFromRequest(fakeReq));
  ok("metaView 带角色/成员/用户列表", view.role === "owner" && Array.isArray(view.members) && Array.isArray(view.users));
  signOut(a.token);
  ok("登出后 cookie 失效", userFromRequest(fakeReq) === null);
  void u; void dev; void b;
}

console.log("— AI 连接授权 —");
{
  const board = "b-ai";
  const c1 = createAiConnection(board, "ChatGPT", "read");
  ok("默认创建 read 连接", c1.scope === "read" && c1.token.startsWith("pxk_"));
  ok("read scope 校验", scopeFromToken(c1.token, board) === "read");
  ok("别的板不认这个 token", scopeFromToken(c1.token, "other") === "none");
  ok("没带 token 是本机模式", scopeFromToken(null, board) === null);
  const c2 = createAiConnection(board, "Claude", "edit");
  ok("可显式批准 edit", scopeFromToken(c2.token, board) === "edit");
  ok("activeConnections 有两个", activeConnections(board).length === 2);
  ok("撤销成功", revokeAiConnection(board, c1.id));
  ok("撤销后 token 变 none", scopeFromToken(c1.token, board) === "none");
  ok("撤销不影响另一连接", scopeFromToken(c2.token, board) === "edit");
  ok("重复撤销失败", !revokeAiConnection(board, c1.id));
}

console.log("— MCP 只读拦截 —");
{
  const t = { rootId: "r", nodes: { r: { id: "r", text: "R", parentId: null, childIds: [], collapsed: false, done: false } } };
  const deps = (scope) => ({ getTree: () => t, setTree: () => {}, boardId: "b1", scope });
  const list = await mcp.handleMcpBody({ jsonrpc: "2.0", id: 1, method: "tools/list" }, deps("read"));
  ok("read 只列 read_plan", list.result?.tools?.length === 1 && list.result.tools[0].name === "read_plan");
  const listE = await mcp.handleMcpBody({ jsonrpc: "2.0", id: 2, method: "tools/list" }, deps("edit"));
  ok("edit 列出全部 11 个工具", listE.result?.tools?.length === 11);
  const blocked = await mcp.handleMcpBody({
    jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "add_branch", arguments: { title: "X" } },
  }, deps("read"));
  ok("read 下写工具被拒", blocked.result?.isError === true && /只读/.test(blocked.result.content[0].text));
  const allowed = await mcp.handleMcpBody({
    jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "read_plan", arguments: {} },
  }, deps("read"));
  ok("read 下读工具可用", !allowed.result?.isError && allowed.result.content[0].text.includes("R"));
  ok("提示词说明 Read 默认", mcp.buildAgentPrompt("http://x", "b1").includes("Read"));
}

console.log("— AES-GCM 保险箱 —");
{
  const secret = "给创始会员的定价：前三个月 199 元";
  ok("初始未加密", !vault.isSealed("b-vault", "n1"));
  ok("加密成功", vault.seal("b-vault", "n1", secret, "4321"));
  ok("加密后标记存在", vault.isSealed("b-vault", "n1"));
  ok("列出板上加密节点", vault.sealedNodes("b-vault").includes("n1"));
  ok("错误 PIN 解不开", vault.open("b-vault", "n1", "0000") === null);
  ok("正确 PIN 还原原文", vault.open("b-vault", "n1", "4321") === secret);
  const raw = fs.readFileSync(path.join(tmp, ".data/vault/b-vault__n1.json"), "utf-8");
  ok("密文文件不含明文", !raw.includes(secret));
  ok("密文文件不含 PIN", !raw.includes("4321"));
  ok("含 salt/iv/tag/ciphertext", ["salt", "iv", "tag", "ciphertext"].every((k) => raw.includes(k)));
  ok("销毁需正确 PIN", (() => { const r = vault.open("b-vault", "n1", "0000"); return r === null; })());
  ok("销毁后不再加密", vault.destroy("b-vault", "n1") && !vault.isSealed("b-vault", "n1"));
  ok("路径穿越被挡", !vault.seal("../evil", "n1", "x", "1234"));
}

console.log("— 实时协作广播 —");
{
  const presence = await import(path.join(ROOT, "src/lib/presence.ts"));
  const boardStore = await import(path.join(ROOT, "src/lib/boardStore.ts"));
  const events = [];
  const off = presence.subscribeStream("b-live", (payload) => events.push(payload));
  const peer = { clientId: "c1", boardId: "b-live", name: "Masha", color: "#2e7d5b", x: 0.4, y: 0.6, at: Date.now() };
  presence.setPeer(peer);
  ok("在场列表有 1 人", presence.listPeers("b-live").length === 1);
  ok("上报触发 presence 事件", events.some((e) => e.startsWith("event: presence")));
  events.length = 0;
  boardStore.updateBoard({ rootId: "r", nodes: { r: { id: "r", text: "R", parentId: null, childIds: [], collapsed: false, done: false } } }, "mcp", "b-live");
  ok("板变更触发 board 事件", events.some((e) => e.startsWith("event: board")));
  ok("一次变更只广播一次", events.filter((e) => e.startsWith("event: board")).length === 1);
  presence.removePeer("b-live", "c1");
  ok("离开后列表清空", presence.listPeers("b-live").length === 0);
  off();
}

// 清理临时目录
try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
process.exit(fail ? 1 : 0);
