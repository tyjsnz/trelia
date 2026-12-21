// 品牌标识与个人层键的冒烟测试
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
let pass = 0, fail = 0;
const ok = (n, c) => { c ? (pass++, console.log("  ✓", n)) : (fail++, console.log("  ✗ FAIL:", n)); };
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf-8");

console.log("— 品牌标识 —");
{
  const pkg = JSON.parse(read("package.json"));
  ok("package name 是 trelia", pkg.name === "trelia");
  ok("版本 2.2.1", pkg.version === "2.2.1");
  ok("浏览器标题", read("src/app/layout.tsx").includes('"Trelia — Visual Planner"'));
  ok("标语", read("src/app/layout.tsx").includes("Give your thoughts something to grow on."));
  for (const f of ["src/components/Toolbar.tsx", "src/components/LoginGate.tsx", "src/components/ShareGate.tsx"]) {
    ok(`${f} 显示 trelia`, read(f).includes(">trelia</"));
  }
  ok("工具栏去掉 clone 徽标", !read("src/components/Toolbar.tsx").includes(">clone</span>"));
  ok("登录门去掉 clone 徽标", !read("src/components/LoginGate.tsx").includes(">clone</span>"));
  ok("README 标题", read("README.md").startsWith("# Trelia"));
  ok("README 说明名字来源", read("README.md").includes("trellis"));

  const mcp = await import(path.join(ROOT, "src/lib/mcp.ts"));
  ok("MCP serverInfo.name", mcp.SERVER_INFO.name === "trelia");
  ok("MCP 版本同步", mcp.SERVER_INFO.version === "2.2.1");
  ok("给 AI 的说明用新名", mcp.buildAgentPrompt("http://x", "b1").includes("Trelia 计划板"));
  ok("只读提示用新名", read("src/lib/mcp.ts").includes("请在 Trelia 的"));
  ok("Claude 配置 key", read("src/components/McpPanel.tsx").includes('"trelia": {'));
  ok("README 的 Claude 配置 key", read("README.md").includes('"trelia": {'));
}

console.log("— 旧品牌不残留 —");
{
  const files = fs.readdirSync(path.join(ROOT, "src"), { recursive: true })
    // 2026-12-19 Windows 下 recursive 返回反斜杠路径，统一成正斜杠再与文件名比对
    .map((f) => String(f).replace(/\\/g, "/"))
    .filter((f) => f.endsWith(".ts") || f.endsWith(".tsx"));
  // 2026-12-21 迁移逻辑已移除，src 下不再有任何 layerpx 白名单，出现即失败
  const bad = files.filter((f) => /layerpx/i.test(read(path.join("src", f))));
  ok("src 下无遗留品牌字样", bad.length === 0, bad.join(", "));
  ok("globalThis 缓存改名", read("src/lib/boardStore.ts").includes("__treliaBoards"));
}

console.log("— 个人层键 —");
{
  const flame = read("src/store/useFlameStore.ts");
  const inbox = read("src/store/useInboxStore.ts");
  ok("火焰用 personalKey", flame.includes('personalKey("flames:v1")'));
  ok("Inbox 用 personalKey", inbox.includes('personalKey("inbox:v1")'));
  // 2026-12-21 迁移逻辑移除后，两个 store 不应再出现旧键或迁移调用
  ok("不再引用旧键", !flame.includes("layerpx-clone") && !inbox.includes("layerpx-clone"));
  ok("不再调用 migratePersonal", !flame.includes("migratePersonal") && !inbox.includes("migratePersonal"));

  const st = await import(path.join(ROOT, "src/lib/storage.ts"));
  ok("新键前缀", st.personalKey("flames:v1") === "trelia:flames:v1");
  ok("不再导出迁移逻辑", typeof st.migratePersonal === "undefined" && typeof st.LEGACY_PREFIX === "undefined");
}

console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
process.exit(fail ? 1 : 0);
