// Today / 火焰层冒烟测试
import { isStep, branchOf, suggestSteps, todayHeadline, eveningLine, MAX_FLAMES } from "./src/lib/flames.ts";

let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log("  ✓", n)) : (fail++, console.log("  ✗ FAIL:", n)); };

// 构造：root -> [Show, Make] ; Show -> [Shoot(完成), Describe] ; Make -> [Schedule]
function mkTree() {
  let c = 0;
  const id = () => "n" + ++c;
  const n = (text, parentId, done = false) => ({ id: "", text, parentId, childIds: [], collapsed: false, done });
  const nodes = {};
  const root = id(); nodes[root] = { ...n("R", null), id: root };
  const show = id(); nodes[show] = { ...n("Show the vibe", root), id: show };
  const make = id(); nodes[make] = { ...n("Make booking easy", root), id: make };
  nodes[root].childIds = [show, make];
  const shoot = id(); nodes[shoot] = { ...n("Shoot the studio", show, true), id: shoot };
  const desc = id(); nodes[desc] = { ...n("Describe the 3 classes", show), id: desc };
  const sched = id(); nodes[sched] = { ...n("Schedule on the homepage", make), id: sched };
  nodes[show].childIds = [shoot, desc];
  nodes[make].childIds = [sched];
  return { rootId: root, nodes };
}
const t = mkTree();
const [root, show, make, shoot, desc, sched] = Object.keys(t.nodes);

console.log("— 只有步骤能点火 —");
ok("根节点不是步骤", !isStep(t, root));
ok("一级分支不是步骤", !isStep(t, show) && !isStep(t, make));
ok("叶子任务是步骤", isStep(t, desc) && isStep(t, sched) && isStep(t, shoot));
ok("不存在的节点不是步骤", !isStep(t, "nope"));

console.log("— 分支上下文 —");
ok("叶子返回所属一级分支", branchOf(t, desc) === "Show the vibe");
ok("另一个分支也正确", branchOf(t, sched) === "Make booking easy");
ok("根节点无分支", branchOf(t, root) === "");

console.log("— 候选建议 —");
{
  const s = suggestSteps(t, "default", []);
  ok("只返回未完成步骤", s.length === 2 && s.every((x) => x.text !== "Shoot the studio"));
  ok("不含目标与分支", !s.some((x) => x.text === "Show the vibe" || x.text === "R"));
  ok("带上分支名", s.find((x) => x.nodeId === desc)?.branch === "Show the vibe");
  const limited = suggestSteps(t, "default", [], 1);
  ok("limit 生效", limited.length === 1);
  const filtered = suggestSteps(t, "default", [{ boardId: "default", nodeId: desc }]);
  ok("已点火的不再建议", filtered.length === 1 && filtered[0].nodeId === sched);
  const other = suggestSteps(t, "default", [{ boardId: "other-board", nodeId: desc }]);
  ok("别的板的火焰不影响本板候选", other.length === 2);
}

console.log("— 文案 —");
ok("空 Today 文案", /one to three/i.test(todayHeadline(0)));
ok("三件文案", todayHeadline(3).includes("Three"));
ok("收尾文案", eveningLine(2).includes("2") && eveningLine(0).includes("还没"));
ok("上限是 3", MAX_FLAMES === 3);

console.log("— 火焰 store —");
{
  const { useFlameStore } = await import("./src/store/useFlameStore.ts");
  const f = useFlameStore.getState();
  const item = (nodeId, text, branch = "Show the vibe", boardId = "default") => ({ nodeId, text, branch, boardId });

  ok("初始为空", f.day.items.length === 0 && f.day.closed.length === 0);
  ok("加入第一件", f.toggle(item(desc, "Describe the 3 classes")) === "added");
  ok("has 能查到", useFlameStore.getState().has("default", desc));
  ok("再次 toggle 是移除", f.toggle(item(desc, "Describe")) === "removed");
  ok("移除后 has 为否", !useFlameStore.getState().has("default", desc));

  f.toggle(item(desc, "Describe"));
  f.toggle(item(sched, "Schedule", "Make booking easy"));
  const third = "n99";
  ok("加入第三件", f.toggle(item(third, "Third", "X")) === "added");
  ok("第四步被拒（full）", f.toggle(item("n100", "Fourth")) === "full");
  ok("数量仍是 3", useFlameStore.getState().day.items.length === MAX_FLAMES);
  ok("空文本拒绝", f.toggle(item("n101", "   ")) === "invalid");

  f.close("default", desc);
  const st = useFlameStore.getState();
  ok("关闭后从 Today 移走", !st.has("default", desc));
  ok("关闭后进入 closed", st.day.closed.some((x) => x.nodeId === desc));
  ok("重复 close 不重复记", (f.close("default", desc), useFlameStore.getState().day.closed.filter((x) => x.nodeId === desc).length === 1));

  f.reopen("default", desc);
  ok("放回 Today", useFlameStore.getState().has("default", desc));
  ok("从 closed 移除", !useFlameStore.getState().day.closed.some((x) => x.nodeId === desc));

  f.clearToday();
  ok("清空今天", useFlameStore.getState().day.items.length === 0 && useFlameStore.getState().day.closed.length === 0);
}

console.log("— 个人性约束 —");
{
  const fs = await import("node:fs");
  const board = fs.readFileSync("./src/lib/boardStore.ts", "utf-8");
  const sync = fs.readFileSync("./src/lib/useBoardSync.ts", "utf-8");
  ok("服务端 boardStore 不引用火焰", !/flame/i.test(board));
  ok("板同步不推送火焰", !/flame/i.test(sync));
  const flameStore = fs.readFileSync("./src/store/useFlameStore.ts", "utf-8");
  ok("火焰只写 localStorage", /localStorage/.test(flameStore) && !/fetch\(/.test(flameStore));
}

console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
process.exit(fail ? 1 : 0);
