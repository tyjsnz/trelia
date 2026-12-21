// 2026-12-19 测试套件固定在 local 模式跑，避免被外部 PX_MODE 污染（smoke-secure 等依赖 local 语义）；
// run-team.mjs 会在本 hook 之后把它覆盖成 team，所以团队模式测试不受影响。
process.env.PX_MODE = "local";

import { register } from "node:module";
import { pathToFileURL } from "node:url";
register("./ts-resolve-hook.mjs", pathToFileURL("./"));
