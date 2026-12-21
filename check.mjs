// 静态接线检查：找出「引用了不存在的文件 / 不存在的具名导出」这类会在浏览器里崩掉的问题。
// 用法：node check.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(ROOT, "src");

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : p.endsWith(".ts") || p.endsWith(".tsx") ? [p] : [];
  });
}

const files = walk(SRC);
const problems = [];

function resolveSpec(spec, fromFile) {
  let base;
  if (spec.startsWith("@/")) base = path.join(SRC, spec.slice(2));
  else if (spec.startsWith(".")) base = path.resolve(path.dirname(fromFile), spec);
  else return null; // 第三方依赖跳过
  for (const c of [base, base + ".ts", base + ".tsx", path.join(base, "index.ts"), path.join(base, "index.tsx")]) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  }
  return "MISSING";
}

// 收集每个文件的导出名（够用的正则版）
const exportsOf = new Map();
for (const f of files) {
  const s = fs.readFileSync(f, "utf-8");
  const names = new Set();
  for (const m of s.matchAll(/export\s+(?:async\s+)?(?:function|const|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/g)) names.add(m[1]);
  for (const m of s.matchAll(/export\s*\{([^}]+)\}/g)) {
    for (const part of m[1].split(",")) {
      const t = part.trim().split(/\s+as\s+/);
      if (t[0] && /^[A-Za-z_$]/.test(t[0])) names.add((t[1] ?? t[0]).trim());
    }
  }
  if (/export\s+default/.test(s)) names.add("default");
  if (/export\s*\*/.test(s)) names.add("*");
  exportsOf.set(f, names);
}

const importRe = /import\s+([\s\S]*?)\s+from\s+["']([^"']+)["']/g;
for (const f of files) {
  const s = fs.readFileSync(f, "utf-8");
  for (const m of s.matchAll(importRe)) {
    const clause = m[1].trim();
    const spec = m[2];
    const target = resolveSpec(spec, f);
    const rel = path.relative(ROOT, f);
    if (target === "MISSING") {
      problems.push(`${rel}: 找不到模块 ${spec}`);
      continue;
    }
    if (!target) continue;

    // 具名导入：检查目标是否真的导出了
    const named = clause.match(/\{([\s\S]*)\}/);
    if (named) {
      const avail = exportsOf.get(target) ?? new Set();
      for (const part of named[1].split(",")) {
        const t = part.trim();
        if (!t) continue;
        const raw = t.split(/\s+as\s+/)[0].trim().replace(/^type\s+/, "");
        if (!raw || !/^[A-Za-z_$]/.test(raw)) continue;
        if (!avail.has(raw) && !avail.has("*")) {
          problems.push(`${rel}: ${spec} 没有导出 ${raw}`);
        }
      }
    } else if (/^[A-Za-z_$][\w$]*$/.test(clause)) {
      // default import：仅对明确写了 export default 的做提示，React 等由 esbuild/TS 兜底
      const avail = exportsOf.get(target) ?? new Set();
      if (!avail.has("default") && !avail.has("*")) {
        problems.push(`${rel}: ${spec} 可能没有 default 导出（${clause}）`);
      }
    }
  }
}

// 事件名一致性：dispatch 的事件都有监听
const eventRe = /CustomEvent\(\s*["']([^"']+)["']/g;
const dispatched = new Set();
const listened = new Set();
for (const f of files) {
  const s = fs.readFileSync(f, "utf-8");
  for (const m of s.matchAll(eventRe)) dispatched.add(m[1]);
  for (const m of s.matchAll(/addEventListener\(\s*["']([^"']+)["']/g)) listened.add(m[1]);
}
for (const e of dispatched) {
  if (!listened.has(e)) problems.push(`事件 ${e} 被派发但没有监听`);
}

if (problems.length) {
  console.log("接线检查发现 %d 个问题：", problems.length);
  problems.forEach((p) => console.log("  ✗", p));
  process.exit(1);
}
console.log(`接线检查通过：${files.length} 个源文件，${dispatched.size} 类自定义事件均有监听`);
