// 最终层冒烟：Inbox / 活动摘要 / PIN 锁 / 事件接线
import { captureLines, groupByArea, loadLabel, normalizeArea, DEFAULT_AREAS } from "./src/lib/inbox.ts";
import { summarizeDiff, sourceLabel } from "./src/lib/diffTree.ts";
import { validPin } from "./src/store/useLockStore.ts";
import { maskInfo } from "./src/lib/lockUI.ts";

let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log("  ✓", n)) : (fail++, console.log("  ✗ FAIL:", n)); };

function mkTree() {
  const nodes = {
    r: { id: "r", text: "R", parentId: null, childIds: ["a"], collapsed: false, done: false },
    a: { id: "a", text: "A", parentId: "r", childIds: ["t"], collapsed: false, done: false },
    t: { id: "t", text: "Task", parentId: "a", childIds: [], collapsed: false, done: false },
  };
  return { rootId: "r", nodes };
}

console.log("— Inbox / Unload —");
{
  const items = captureLines("  买镜子\n\n  写课程介绍  \n问一下第三位老师", 1000);
  ok("一行一条、过滤空行", items.length === 3);
  ok("不做结构化解析（保留原文）", items[0].text === "买镜子" && items[1].text === "写课程介绍");
  ok("id 唯一", new Set(items.map((x) => x.id)).size === items.length);
  ok("空输入返回空", captureLines("  \n\n").length === 0);
  const grouped = groupByArea([{ ...items[0], area: "Work" }, items[1], items[2]]);
  ok("未归类排最前", grouped[0].area === "未归类");
  ok("区域分组正确", grouped.some((g) => g.area === "Work" && g.items.length === 1));
  ok("区域名合法化", normalizeArea("  读书  ") === "读书" && normalizeArea("x".repeat(50)).length === 20);
  ok("默认区域符合官方设定", [...DEFAULT_AREAS].join(",") === "Work,Dreams,Learning");
  ok("负荷文案有梯度", loadLabel(0) !== loadLabel(5) && loadLabel(5) !== loadLabel(20));
}

console.log("— 活动摘要 —");
{
  const t = mkTree();
  ok("无改动不产生条目", summarizeDiff(t, t, "browser").length === 0);
  ok("来源标签", sourceLabel("mcp") === "AI" && sourceLabel("browser") === "你");

  const added = { ...t, nodes: { ...t.nodes, x: { id: "x", text: "新任务", parentId: "a", childIds: [], collapsed: false, done: false } } };
  added.nodes.a = { ...added.nodes.a, childIds: ["t", "x"] };
  ok("识别新增", summarizeDiff(t, added, "browser").some((e) => e.kind === "add" && e.text.includes("新任务")));
  ok("新增带来源与时间戳", summarizeDiff(t, added, "mcp", 12345).every((e) => e.source === "mcp" && e.at === 12345));

  const renamed = { ...t, nodes: { ...t.nodes, t: { ...t.nodes.t, text: "改过的任务" } } };
  ok("识别改名", summarizeDiff(t, renamed, "browser").some((e) => e.kind === "rename"));

  const done = { ...t, nodes: { ...t.nodes, t: { ...t.nodes.t, done: true } } };
  ok("识别完成", summarizeDiff(t, done, "browser").some((e) => e.kind === "done"));

  const moved = { ...t, nodes: { ...t.nodes, t: { ...t.nodes.t, parentId: "r" }, a: { ...t.nodes.a, childIds: [] }, r: { ...t.nodes.r, childIds: ["a", "t"] } } };
  ok("识别移动", summarizeDiff(t, moved, "browser").some((e) => e.kind === "move"));

  const { [t.nodes.t.id]: _, ...rest } = t.nodes;
  const removed = { rootId: t.rootId, nodes: { ...rest, a: { ...rest.a, childIds: [] } } };
  ok("识别删除", summarizeDiff(t, removed, "browser").some((e) => e.kind === "remove"));

  const branchRemoved = { rootId: t.rootId, nodes: { r: { ...t.nodes.r, childIds: [] } } };
  ok("删分支带子节点数", summarizeDiff(t, branchRemoved, "browser").some((e) => /及其/.test(e.text)));

  const replaced = { rootId: "zzz", nodes: { zzz: { id: "zzz", text: "新计划", parentId: null, childIds: [], collapsed: false, done: false } } };
  const rs = summarizeDiff(t, replaced, "mcp");
  ok("整板替换只出一条概括", rs.length === 1 && rs[0].kind === "collapse-tree");
  ok("limit 生效", summarizeDiff(null, added, "browser", Date.now(), 2).length <= 2);
}

console.log("— 加密锁标记（客户端状态）—");
{
  const { useLockStore } = await import("./src/store/useLockStore.ts");
  const L = useLockStore.getState();
  ok("初始无锁", L.lockedCount("b1") === 0);
  L.setLocked("b1", ["n1", "n2"]);
  ok("批量设置锁标记", L.lockedCount("b1") === 2 && L.isLocked("b1", "n1"));
  ok("不影响别的板", L.lockedCount("b2") === 0);
  L.markUnlocked("b1", "n1");
  ok("会话解锁生效", L.isUnlocked("b1", "n1") && L.isLocked("b1", "n1"));
  L.markLocked("b1", "n1");
  ok("重新上锁清掉会话解锁", !L.isUnlocked("b1", "n1"));
  L.markRemoved("b1", "n1");
  ok("永久解锁移除标记", !L.isLocked("b1", "n1") && L.lockedCount("b1") === 1);
  ok("重复标记不重复", (L.markLocked("b1", "n2"), L.lockedCount("b1") === 1));

  // 会话明文只进内存，不写回板上
  L.markUnlocked("b1", "n2", "机密原文");
  const cur = useLockStore.getState();
  ok("会话解锁带明文缓存", cur.isUnlocked("b1", "n2") && cur.revealed["b1:n2"] === "机密原文");
  const mi = maskInfo(cur.locked, cur.unlocked, cur.revealed, "b1", "n2");
  ok("maskInfo 会话解锁后不遮挡", mi.isLocked && !mi.masked && mi.text === "机密原文");
  const mi2 = maskInfo(cur.locked, cur.unlocked, cur.revealed, "b1", "n3");
  ok("maskInfo 未锁卡无明文", !mi2.isLocked && !mi2.masked && mi2.text === null);
  L.markRemoved("b1", "n2");
  ok("永久解锁清掉明文缓存", useLockStore.getState().revealed["b1:n2"] === undefined);
}

console.log("— 个人层不外泄 —");
{
  const fs = await import("node:fs");
  for (const f of ["src/lib/boardStore.ts", "src/lib/useBoardSync.ts", "src/app/api/board/route.ts", "src/app/api/mcp/route.ts"]) {
    const s = fs.readFileSync(f, "utf-8");
    ok(`${f} 不引用火焰/Inbox/锁`, !/useFlameStore|useInboxStore|useLockStore/.test(s));
  }
  const flame = fs.readFileSync("src/store/useFlameStore.ts", "utf-8");
  const inbox = fs.readFileSync("src/store/useInboxStore.ts", "utf-8");
  ok("火焰只写 localStorage", /localStorage/.test(flame) && !/fetch\(/.test(flame));
  ok("Inbox 只写 localStorage", /localStorage/.test(inbox) && !/fetch\(/.test(inbox));
}

console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
process.exit(fail ? 1 : 0);
