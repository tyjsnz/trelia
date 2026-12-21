// 粘贴解析器测试：node smoke-parse.mjs
import { parseToTree, mergeIntoTree, looksLikeAiAnswer } from "./src/lib/parse.ts";
import { toOutline, toggleDone } from "./src/lib/tree.ts";

let pass = 0, fail = 0;
const ok = (cond, msg) => { cond ? pass++ : fail++; console.log(cond ? `  ✓ ${msg}` : `  ✗ ${msg}`); };

// 收集某节点下所有文本，便于断言
function texts(state, id = state.rootId, acc = []) {
  const n = state.nodes[id];
  if (!n) return acc;
  for (const c of n.childIds) { acc.push(state.nodes[c].text); texts(state, c, acc); }
  return acc;
}
function branches(state) { return state.nodes[state.rootId].childIds.map((id) => state.nodes[id].text); }
function depth(state, id) { let d = 0, c = state.nodes[id]; while (c && c.parentId) { d++; c = state.nodes[c.parentId]; } return d; }
function maxDepth(state) { return Math.max(...Object.keys(state.nodes).map((id) => depth(state, id))); }

console.log("\n[1] Markdown 标题层级 -> 树层级");
{
  const md = `# 开工作室
## 镜子与音响
### 报价
### 安装排期
## 招第三位老师
### 发帖
## 创始会员页`;
  const { state, strategy } = parseToTree(md);
  ok(strategy.includes("markdown-heading"), "识别为 heading 策略");
  ok(state.nodes[state.rootId].text === "开工作室", "一级标题成为根节点");
  ok(branches(state).length === 3, `二级标题成为分支，实际=${branches(state).length}`);
  ok(maxDepth(state) === 2, `三级标题成为子节点，最大深度=${maxDepth(state)}`);
  ok(texts(state).includes("安装排期"), "深层节点存在");
}

console.log("\n[2] 缩进文本 -> 层级（空格与 tab）");
{
  const raw = `目标：网站上线
  做视觉
    拍工作室
    写三类课程
  做预约
    首页排期
    手机端测试`;
  const { state } = parseToTree(raw);
  ok(branches(state).length === 2, `两个顶层分支，实际=${branches(state).length}`);
  ok(maxDepth(state) === 2, `缩进映射为两层，最大深度=${maxDepth(state)}`);
  ok(texts(state).includes("手机端测试"), "深层节点内容正确");
}

console.log("\n[3] checkbox 解析 + 完成态");
{
  const md = `- [x] 课程预约已可用
- [x] 陶艺订单已可用
- [ ] 拍工作室
- [ ] 写三类课程`;
  const { state, strategy } = parseToTree(md);
  ok(strategy.includes("checkbox"), "识别为 checkbox 策略");
  const all = state.nodes[state.rootId].childIds;
  ok(all.length === 4, `4 个任务，实际=${all.length}`);
  const doneCount = all.filter((id) => state.nodes[id].done).length;
  ok(doneCount === 2, `[x] 映射为已完成，实际=${doneCount}`);
}

console.log("\n[4] 项目符号 / 序号平铺");
{
  const r1 = parseToTree("- 苹果\n- 香蕉\n- 梨");
  ok(r1.branches !== undefined || branches(r1.state).length === 3, `bullet 平铺为 3 分支，实际=${branches(r1.state).length}`);
  const r2 = parseToTree("1. 第一件事\n2. 第二件事\n3. 第三件事");
  ok(branches(r2.state).length === 3, `序号平铺为 3 分支，实际=${branches(r2.state).length}`);
  ok(r2.strategy.includes("numbered"), "识别为 numbered 策略");
}

console.log("\n[5] 键值结构 -> 分支 + 子节点");
{
  const kv = `镜子与音响: 11月18日前完成
第三位老师: 本周发帖
创始会员页: 定价与表单
Instagram: 每周三条`;
  const { state, strategy } = parseToTree(kv);
  ok(strategy.includes("keyvalue"), "识别为 keyvalue 策略");
  ok(branches(state).length === 4, `4 个分支，实际=${branches(state).length}`);
  const first = state.nodes[state.rootId].childIds[0];
  ok(state.nodes[first].text === "镜子与音响", `分支标题取键，实际=${state.nodes[first].text}`);
  ok(state.nodes[first].childIds.length === 1, "值成为子节点");
}

console.log("\n[6] 空行分组 -> 每组一个分支 + 子行");
{
  const g = `目标：网站改版
拍工作室
写三类课程

预约流程
首页排期
手机端测试`;
  const { state, strategy } = parseToTree(g);
  ok(strategy.includes("blankline-group"), "识别为空行分组策略");
  ok(/网站改版/.test(state.nodes[state.rootId].text), `第一段首行成为根节点（实际=${state.nodes[state.rootId].text}）`);
  ok(state.nodes[state.rootId].childIds.length === 3, `根下直接子节点=3（拍工作室/写三类课程/预约流程），实际=${state.nodes[state.rootId].childIds.length}`);
  const bp = state.nodes[state.rootId].childIds;
  const flow = bp.find((id) => state.nodes[id].text === "预约流程");
  ok(flow && state.nodes[flow].childIds.length === 2, "预约流程带 2 个子节点");
}

console.log("\n[7] 兜底：纯行文本");
{
  const { state, strategy } = parseToTree("想到什么写什么\n随便记两句\n再补一条");
  ok(strategy.includes("plain-lines"), "走 plain-lines 兜底");
  ok(branches(state).length === 3, `3 行 -> 3 分支，实际=${branches(state).length}`);
}

console.log("\n[8] 单行输入 / 空输入 / 自定义根节点");
{
  const s1 = parseToTree("只有一个目标");
  ok(s1.strategy.includes("single-line"), "单行识别为 single-line");
  ok(branches(s1.state).length === 1, "单行也落成 1 个分支（一个词也是计划）");
  const s2 = parseToTree("   \n  ");
  ok(Object.keys(s2.state.nodes).length === 1, "空输入只留根节点");
  const s3 = parseToTree("- a\n- b", "我自己的目标");
  ok(s3.state.nodes[s3.state.rootId].text === "我自己的目标", "自定义根节点生效");
}

console.log("\n[9] 混合脏输入不崩（AI 回答常见长相）");
{
  const messy = `好的，这是给你的计划：

## 1. 镜子与音响
- [ ] 拿两份报价
- [ ] 订安装档期

## 2. 招第三位老师
1. 本地社群发帖
2. 试讲三轮

希望这些对你有帮助！如需调整可以告诉我。`;
  const { state, count } = parseToTree(messy);
  ok(Object.keys(state.nodes).length >= 4, `脏输入仍能解析出结构，节点数=${Object.keys(state.nodes).length}`);
  ok(count > 0, `count>0，实际=${count}`);
  const all = texts(state).join(" ");
  ok(!all.includes("希望这些对你有帮助"), "结尾客套话不应成为主要节点（或被吸收）");
}

console.log("\n[10] 并入已有树");
{
  const base = parseToTree("原有计划").state;
  const inc = parseToTree("- 子任务A\n- 子任务B").state;
  const merged = mergeIntoTree(base, inc, "粘贴进来的");
  ok(branches(merged).length === 2, `原根下 2 个分支，实际=${branches(merged).length}`);
  const nb = merged.nodes[merged.rootId].childIds[1];
  ok(merged.nodes[nb].text === "粘贴进来的", "新分支标题正确");
  ok(merged.nodes[nb].childIds.length === 2, "incoming 子节点被挂到新分支下");
}

console.log("\n[11] AI 回答气味检测");
{
  ok(looksLikeAiAnswer("以下是计划：\n\n## 1. 第一步\n\n希望这些对你有帮助"), "识别 AI 回答");
  ok(!looksLikeAiAnswer("买菜\n做饭\n洗碗"), "普通笔记不误判");
}

console.log("\n[12] 导出 -> 再导入 往返");
{
  const t1 = parseToTree("镜子与音响\n  拿报价\n  订档期\n招老师\n  发帖").state;
  const outline = toOutline(t1);
  const t2 = parseToTree(outline, "往返测试").state;
  ok(texts(t2).includes("拿报价"), "大纲可回灌（往返保留内容）");
}

console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
process.exit(fail > 0 ? 1 : 0);
