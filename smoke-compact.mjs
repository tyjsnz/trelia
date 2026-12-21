// Compact 样式回归：文字换行、行高估算、节点不重叠
import fs from "node:fs";

let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log("  ✓", n)) : (fail++, console.log("  ✗ FAIL:", n)); };

console.log("— 渲染层：不能截断，必须换行 —");
{
  const card = fs.readFileSync("src/components/TreeNodeCard.tsx", "utf-8");
  ok("不再使用 truncate", !/\btruncate\b/.test(card));
  ok("文本区允许换行与长词折行", /whitespace-pre-wrap break-words/.test(card));
  ok("compact 用 min-height 而非固定高度", card.includes('min-h-[34px]') && !card.includes('h-[32px]'));
  ok("comfort 最小高度与估算一致", card.includes('min-h-[42px]'));
  ok("compact 是纸面行（无描边卡片）", card.includes('bg-transparent hover:bg-ink/[0.028]'));
  ok("左侧层级细竖线", card.includes('bg-ink/50') && card.includes('bg-ink/20'));
  ok("去掉三层叠影，改为计数 chip", !card.includes('absolute left-[2px] top-[3px]') && card.includes('rounded-full border tabular-nums'));
  ok("编辑框行高由密度决定", card.includes('compact ? "text-[12px] leading-[17px]"'));
  ok("悬浮按钮在 compact 下缩小", card.includes('compact ? "h-5 w-5"'));
}

console.log("— 高度估算与 DOM 行高对齐 —");
{
  const { heightForText, metricsFor, widthForDepth } = await import("./src/lib/layout.ts");
  const base = metricsFor("compact").h;
  const w = widthForDepth(2, "compact");
  // DOM: py-[7px] + n 行 × leading-[17px]，min-h 34
  const dom = (lines) => Math.max(34, 7 + lines * 17 + 7);
  ok("单行估算 == DOM", heightForText("短", w, "compact") === base && base === dom(1));
  const three = heightForText("很长".repeat(22), w, "compact");
  ok("多行估算 == DOM 行网格", three > base && three === dom((three - 14) / 17));
  for (const text of ["a", "a".repeat(60), "中文".repeat(30), "第一行\n第二行", "x".repeat(200)]) {
    const h = heightForText(text, w, "compact");
    ok(`估算高度落在行网格上 (${text.slice(0, 8)}…)`, h === base || (h - 14) % 17 === 0);
  }
  ok("comfort 估算不低于 42", Math.min(...["短", "很长".repeat(30)].map((t) => heightForText(t, widthForDepth(2, "comfort"), "comfort"))) >= 42);
}

console.log("— 长文本节点在布局中不重叠 —");
{
  const { createTree, addChild, addSibling } = await import("./src/lib/tree.ts");
  const { layoutTree, computeLayout } = await import("./src/lib/layout.ts");
  let t = createTree("一个稍微长一点的目标标题用来测试换行");
  let r = addChild(t, t.rootId, "分支一：".repeat(12));
  t = r.state;
  r = addChild(t, t.rootId, "分支二");
  t = r.state;
  let prev = null;
  for (const text of ["短任务", "很长很长很长很长很长很长很长很长很长很长很长很长很长的任务描述", "再来一条普通任务"]) {
    const a = prev ? addSibling(t, prev) : addChild(t, r.id, text);
    t = a.state;
    prev = a.id;
  }

  for (const density of ["compact", "comfort"]) {
    const L = layoutTree(t, null, density);
    let overlap = 0;
    for (let i = 0; i < L.nodes.length; i++) {
      for (let j = i + 1; j < L.nodes.length; j++) {
        const a = L.nodes[i], b = L.nodes[j];
        const xHit = a.x < b.x + b.width && b.x < a.x + a.width;
        const yHit = a.y < b.y + b.height && b.y < a.y + a.height;
        if (xHit && yHit) overlap++;
      }
    }
    ok(`${density}: ${L.nodes.length} 个节点矩形互不重叠`, overlap === 0);
    ok(`${density}: 长文本节点高度大于基准行高`, L.nodes.some((n) => n.height > (density === "compact" ? 34 : 42)));
    const cn = computeLayout(t, null, density);
    ok(`${density}: computeLayout 节点数与布局一致`, cn.nodes.length === L.nodes.length);
  }
}

console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
process.exit(fail ? 1 : 0);
