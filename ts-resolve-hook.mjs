// 最小 resolve hook：把 @/xxx、无扩展名的相对 import 与绝对路径指到真实的 .ts 文件
// 2026-12-19 新增 load hook：用 typescript 转译 TS 源码，使测试不再依赖 Node 22.18+ 的原生 type stripping
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, isAbsolute, resolve as joinPath } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = joinPath(HERE, "src");

export function resolve(specifier, context, next) {
  let base = null;
  if (specifier.startsWith("@/")) {
    base = joinPath(SRC, specifier.slice(2));
  } else if (specifier.startsWith(".")) {
    const parent = context.parentURL ? dirname(fileURLToPath(context.parentURL)) : process.cwd();
    base = joinPath(parent, specifier);
  } else if (isAbsolute(specifier)) {
    // 2026-12-19 Windows: ESM loader 不认 "E:\..." 盘符路径，必须由这里转成 file:// URL
    base = specifier;
  } else if (
    specifier === "zustand" &&
    !existsSync(joinPath(HERE, "node_modules/zustand/package.json"))
  ) {
    // 沙盒里 zustand 安装不完整（缺 vanilla 与 package.json），测试时用最小 stub 顶替
    return {
      url: pathToFileURL(joinPath(HERE, "test-stubs/zustand.mjs")).href,
      shortCircuit: true,
    };
  } else {
    return next(specifier, context);
  }
  for (const c of [base, base + ".ts", base + ".tsx", joinPath(base, "index.ts")]) {
    if (existsSync(c)) return { url: pathToFileURL(c).href, shortCircuit: true };
  }
  return next(specifier, context);
}

// 2026-12-19 TS 转译：Node 原生只在 22.18+ 才能加载 .ts，这里用 typescript 兜底，README 声明的 18.18+ 即可跑测试
export function load(url, context, next) {
  if (!url.startsWith("file:")) return next(url, context);
  const file = fileURLToPath(url);
  if (!file.endsWith(".ts") && !file.endsWith(".tsx")) return next(url, context);
  const out = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
    fileName: file,
  });
  // 显式声明 module，避免 Node 报 MODULE_TYPELESS_PACKAGE_JSON 警告
  return { format: "module", source: out.outputText, shortCircuit: true };
}
