// MCP 层测试：工具调用 + JSON-RPC 协议
import { applyToolCall, toOutlineWithIds, doneLeafIds, findNode } from "./src/lib/toolRunner.ts";
import { handleMcpBody } from "./src/lib/mcp.ts";
import { createTree, addChild, toggleDone } from "./src/lib/tree.ts";

let pass = 0, fail = 0;
const ok = (c, m) => c ? (pass++, console.log("  ✓ " + m)) : (fail++, console.log("  ✗ " + m));

function fresh() {
  let t = createTree("开工作室");
  const a = addChild(t, t.rootId, "镜子与音响");
  t = a.state;
  const b = addChild(t, t.rootId, "招第三位老师");
  t = b.state;
  const c = addChild(t, a.id, "拿两份报价");
  t = c.state;
  return { t, branchA: a.id, branchB: b.id, taskC: c.id };
}

console.log("— applyToolCall —");
{
  const { t, branchA } = fresh();
  const r = applyToolCall(t, "add_branch", { text: "开业优惠页" });
  ok(r.nodes[branchA].childIds.length === 1 === false || Object.keys(r.nodes).length > Object.keys(t.nodes).length, "add_branch 挂到根节点");
  const kids = r.nodes[r.rootId].childIds.map((id) => r.nodes[id].text);
  ok(kids.includes("开业优惠页"), "add_branch 出现在根下");
}
{
  const { t, branchA } = fresh();
  const r = applyToolCall(t, "add_task", { text: "订 24 张瑜伽垫", parentId: branchA });
  const names = r.nodes[branchA].childIds.map((id) => r.nodes[id].text);
  ok(names.includes("订 24 张瑜伽垫"), "add_task 挂到指定分支");
  const d = applyToolCall(t, "add_task", { text: "已完成的事", parentId: branchA, done: true });
  const dn = d.nodes[branchA].childIds.map((id) => d.nodes[id]).find((n) => n.text === "已完成的事");
  ok(dn?.done === true, "add_task done=true 直接完成");
}
{
  const { t, taskC } = fresh();
  const r = applyToolCall(t, "complete_task", { nodeId: taskC });
  ok(r.nodes[taskC].done === true, "complete_task");
  ok(applyToolCall(r, "complete_task", { nodeId: taskC }) === r, "重复 complete 不产生新状态");
  ok(applyToolCall(t, "uncomplete_task", { nodeId: taskC }) === t, "uncomplete 对未完成节点无效");
}
{
  const { t, branchA } = fresh();
  const r = applyToolCall(t, "rename_node", { nodeId: branchA, text: "镜子与音响（11/18 前）" });
  ok(r.nodes[branchA].text === "镜子与音响（11/18 前）", "rename_node");
}
{
  const { t, taskC, branchA, branchB } = fresh();
  const r = applyToolCall(t, "move_node", { nodeId: taskC, newParentId: branchB });
  ok(r.nodes[branchB].childIds.includes(taskC) && !r.nodes[branchA].childIds.includes(taskC), "move_node 跨分支");
  ok(applyToolCall(t, "move_node", { nodeId: taskC, newParentId: taskC }) === t, "不能移到自己");
}
{
  const { t, branchA, branchB } = fresh();
  const r = applyToolCall(t, "delete_node", { nodeId: branchA });
  ok(!r.nodes[branchA] && r.nodes[branchB], "delete_node 删分支含子树");
  ok(applyToolCall(t, "delete_node", { nodeId: t.rootId }) === t, "不能删根");
}
{
  const { t } = fresh();
  const r = applyToolCall(t, "paste_plan", { text: "# 新目标\n## 分支一\n- 任务 1\n- 任务 2" });
  ok(r.nodes[r.rootId].text === "新目标", "paste_plan replace 换根");
  const m = applyToolCall(t, "paste_plan", { text: "# 并入的分支\n- a\n- b", mode: "merge" });
  const rootKids = m.nodes[m.rootId].childIds.map((id) => m.nodes[id].text);
  const br = m.nodes[m.rootId].childIds.map((id) => ({ ...m.nodes[id], id })).find((n) => n.text === "并入的分支");
  // 解析树有根标题+子节点时：标题作为新分支，子节点挂在其下（不再多套一层）
  ok(br && m.nodes[br.id].childIds.map((i) => m.nodes[i].text).join(",") === "a,b",
    "paste_plan merge 作为新分支并入（a/b 挂在新分支下）");
  ok(applyToolCall(t, "paste_plan", { text: "   " }) === t, "空文本不改动");
}
{
  let t = createTree("p");
  const a = addChild(t, t.rootId, "b1"); t = a.state;
  const x = addChild(t, a.id, "t1"); t = x.state;
  const y = addChild(t, a.id, "t2"); t = toggleDone(y.state, y.id);
  const z = addChild(t, a.id, "t3"); t = toggleDone(z.state, z.id);
  ok(doneLeafIds(t).length === 2, "doneLeafIds 只数已完成的叶子");
  const r = applyToolCall(t, "clear_done", {});
  const left = Object.values(r.nodes).filter((n) => n.parentId !== null).map((n) => n.text);
  ok(!left.includes("t2") && !left.includes("t3") && left.includes("t1"), "clear_done 清掉已完成叶子");
}
const ft = fresh().t;
ok(applyToolCall(ft, "不存在的工具", {}) === ft, "未知工具原样返回");
{
  const { t } = fresh();
  const m = applyToolCall(t, "paste_plan", { text: "# 并入的分支\n- 子任务 A\n- 子任务 B", mode: "merge" });
  const br2 = Object.values(m.nodes).find((n) => n.text === "并入的分支");
  const ids = Object.values(m.nodes).filter((n) => n.text.startsWith("子任务")).map((n) => n.id);
  ok(ids.length === 2 && ids.every((id) => m.nodes[id] && m.nodes[id].parentId === br2.id), "merge 拷入的子节点 id 在本树内可查");
}

console.log("— 大纲与查找 —");
{
  const { t, taskC } = fresh();
  const outline = toOutlineWithIds(t);
  ok(outline.includes(`\`${taskC}\``), "大纲带 nodeId");
  ok(outline.startsWith("# 开工作室"), "大纲首行是目标");
  ok(findNode(t, taskC)?.text === "拿两份报价" && findNode(t, "nope") === null, "findNode");
}

console.log("— JSON-RPC / MCP —");
{
  const t0 = fresh().t;
  let called = null;
  const d = { getTree: () => t0, setTree: (t) => { called = t; } };
  const init = await handleMcpBody({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }, d);
  ok(init.result?.serverInfo?.name === "trelia", "initialize");
  ok(init.result?.capabilities?.tools, "声明 tools 能力");

  const list = await handleMcpBody({ jsonrpc: "2.0", id: 2, method: "tools/list" }, d);
  const names = list.result?.tools?.map((x) => x.name) ?? [];
  ok(names.length === 11 && names.includes("paste_plan") && names.includes("undo_last_ai_change"), "tools/list 返回 11 个工具（含 AI 撤销）");
  ok(list.result.tools.every((x) => x.inputSchema?.type === "object"), "每个工具都有 inputSchema");

  const call = await handleMcpBody(
    { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "read_plan", arguments: {} } }, d);
  ok(called === null, "read_plan 是只读，不触发写入");
  ok(call.result?.content?.[0]?.text?.includes("开工作室"), "tools/call read_plan 返回大纲");
const bad = await handleMcpBody({ jsonrpc: "2.0", id: 4, method: "tools/call", params: {} }, d);
  ok(bad.error?.code === -32602, "缺 name 报 -32602");
  const noMethod = await handleMcpBody({ jsonrpc: "2.0", id: 5, method: "nope" }, d);
  ok(noMethod.error?.code === -32601, "未知方法报 -32601");
  const badReq = await handleMcpBody({ foo: 1 }, d);
  ok(badReq.error?.code === -32600, "非法请求报 -32600");
  const ping = await handleMcpBody({ jsonrpc: "2.0", id: 6, method: "ping" }, d);
  ok(ping.result !== undefined, "ping");
  const note = await handleMcpBody({ jsonrpc: "2.0", method: "notifications/initialized" }, d);
  ok(note === null, "通知不返回内容");

  let written = null;
  const wd = { getTree: () => fresh().t, setTree: (t) => { written = t; } };
  const w = await handleMcpBody(
    { jsonrpc: "2.0", id: 7, method: "tools/call", params: { name: "add_task", arguments: { text: "写邀请文案", parentId: "x" } } },
    wd
  );
  ok(written === null && w.result?.content?.[0]?.text?.includes("参数无效"), "无效 parentId 不写入");

  const batch = await handleMcpBody(
    [
      { jsonrpc: "2.0", id: 8, method: "tools/list" },
      { jsonrpc: "2.0", id: 9, method: "ping" },
    ],
    d
  );
  ok(Array.isArray(batch) && batch.length === 2, "batch 请求");
}

console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
process.exit(fail ? 1 : 0);
