# Trelia

**Give your thoughts something to grow on.**

一个可本地运行的可视化计划工具：把杂乱想法变成「目标 → 分支 → 任务」的计划树，同一份数据可切换五种视图，并让 AI 通过 MCP 直接读写计划板。

名字取自 `trellis`（藤架）+ `-ia`——让想法顺着架子长成结构。元音结尾、无辅音簇，跨语言好读好念。

技术栈：Next.js 14（App Router）+ TypeScript + React Flow + Zustand + Tailwind CSS。无第三方服务、无数据库、无外部账号，开箱即跑。

---

## 运行

```bash
npm install          # 国内慢可用 npm install --registry=https://registry.npmmirror.com
npm run dev          # http://localhost:3000
```

需要 Node 18.18+（建议 20/22）。Windows / macOS / Linux 均可，快捷键与文案会按平台自动显示 `Ctrl` 或 `⌘`。窄屏（<640px）自动切换底部导航与「更多」菜单。

### 内部标识说明

以下标识沿用 `px` 前缀，是历史命名而非品牌残留：`px_user` 会话 cookie、`px:` 前缀的浏览器自定义事件、`pxk_` 前缀的 AI 连接令牌、`.data/` 目录名。改动它们会让已有的会话与 AI 连接令牌失效，故保持不变。

### 部署到公网：务必切换团队模式

**默认是 `local` 模式：不登录也能读写所有板。直接把 `npm run dev` / `npm start` 暴露到公网，等于任何人都能改你的计划。** 公网部署前设置：

```bash
# Windows PowerShell
$env:PX_MODE="team"; npm run dev
# macOS / Linux
PX_MODE=team npm run dev
```

| 环境变量 | 默认 | 作用 |
|---|---|---|
| `PX_MODE` | `local` | `local`=匿名可用（本机/内网）；`team`=强制登录、每人私有板 |
| `PX_ALLOW_SIGNUP` | `1` | team 模式下设 `0` 可关闭自助注册，由管理员维护账号 |

`team` 模式下的行为：

- 所有 API（board / boards / activity / vault / presence）无会话一律 401；`/api/mcp` 略有不同——GET 只回服务发现元信息（`scope:"none"`，不含任何板数据），无 Bearer token 的 JSON-RPC 调用一律返回 `-32001 连接未授权或已被撤销`；前端显示全屏登录门，不是只遮界面。
- 每个账号注册/登录时自动创建 `home-<userId>` 板（含真实板数据文件与种子树，不只是权限元数据），owner 是自己、`private`，别人看不到也改不了。
- 新创建的板自动归创建者所有且私有；「分享」生成的链接不会变成公开可写。
- 共享有两条路：在「权限」里按名字邀请 `editor`（可改）或 `reader`（只读），或把可见性改成 `link-read`（登录用户可读）/ `open`（登录用户可读、但仍不能写）。
- MCP 的 Edit 必须走「权限 → AI connections」显式批准的 Bearer token；仅凭登录只给 Read。
- 面板右上角会显示当前是 `team · 强制登录` 还是 `local · 匿名可用`。

**2.1.1 修复（团队模式登录后卡门页）**：早期版本 `ensureHomeBoard` 只写了权限元数据、没创建 `.data/boards/home-*.json`，导致 `/api/board` 返回 404，页面一直停在「申请访问」门页，「创建自己的板 / Try later」只是刷新。同时页面在 boardId 解析完成前就用 `default` 去连 SSE 和板接口，刷出 401。现在首屏解析完成后才挂载同步层，个人板登录即落盘，`/api/board` 对自己的 home 板还有惰性重建兜底；门页在团队模式下改为「回到我的板」；首次同步无条件采用服务端树，避免本地种子覆盖并产生假活动记录。

> 公网部署还建议：HTTPS、反向代理限制 `.data/` 目录访问、定期备份 `.data/`（账号、板、活动、加密卡片都在里面）。本项目的账号是本地文件实现，不是 OAuth / IdP。

```bash
npm run test:all     # 接线检查 + 10 套冒烟测试（含 team 模式、品牌迁移、Compact 换行）
npm run build        # 生产构建
```

---

## 功能全景

### 五种视图

| 视图 | 快捷键（Win / Mac） | 说明 |
|---|---|---|
| Tree | `Ctrl+1` / `⌘1` | React Flow 横向计划树，左键拖空白平移、滚轮缩放、左下角小地图、连线可重挂 |
| List | `Ctrl+2` / `⌘2` | 缩进大纲，适合逐条勾选 |
| Board | `Ctrl+3` / `⌘3` | 每个一级分支一列，列头带进度条 |
| Today | `Ctrl+4` / `⌘4` | 个人火焰层：只挑 1–3 件事，关掉即在板上勾掉 |
| Inbox | `Ctrl+5` / `⌘5` | 先倒空脑子，一行一条不做决定；含快速板切换器 |

### 编辑手感（三个结构视图通用）

| 键 | 行为 |
|---|---|
| `Enter` | 新建**同级**节点并直接输入 |
| `Tab` | 编辑态新建子节点 / 非编辑态缩进当前节点 |
| `Shift+Tab` | 反缩进 |
| `Ctrl+Enter` / `⌘⏎` | 新建子节点 |
| `F2`、双击、单击已选中 | 进入编辑 |
| `Space` | 切换完成 |
| `F` | 给选中步骤点火 / 熄焰 |
| `Delete` / `Backspace` | 删除节点（含子树） |
| 方向键 | 上下选兄弟、左右跳父/长子 |
| `Esc` | 退编辑 → 退聚焦 → 取消选中 |
| `Ctrl+K` / `⌘K` | 命令面板 |
| `Ctrl+Shift+K` / `⌘⇧K` | 快速收集到 Inbox |
| `Ctrl+Shift+F` / `⌘⇧F` | Super Focus |

### 协作与权限

- **本地账号**：可选注册/登录（scrypt 加盐哈希 + HttpOnly cookie）。不登录也能用；认领板后才启用角色。
- **板权限**：`owner / editor / reader`，三档可见性（链接可编辑 / 链接只读 / 仅成员），按名字邀请成员，只读角色推送会被 403 拒掉。
- **实时协作光标**：SSE 广播在线成员与光标位置（视口归一化坐标），工具栏显示在线头像与人数；同一事件流也即时推送板变更，取代 3 秒轮询的迟滞（轮询保留作断线兜底）。
- **AI 连接授权**：在「权限 → AI connections」显式批准某个客户端的 Read 或 Edit，颁发 `pxk_` Bearer 令牌，可随时撤销（立即失效，活动历史保留）。`read` 连接只列得出 `read_plan`，写工具直接被拒。
- **活动历史**：服务端记录「谁改了什么」，AI 改动标橙色，抽屉里可看、可点条目在树里定位。

### 其他能力

- **Paste the mess**：Markdown 标题 / 复选框 / 缩进 / 项目符号 / 键值 / 空行分组 / 纯行文本，7 种解析策略，可「替换」或「并入」当前计划，弹窗标题栏可拖动。
- **地图样式**：`Card`（白底描边卡片）与 `Compact`（纸面大纲行：无边框、左侧层级细竖线、状态细环、折叠显示计数 chip），后者一屏能看到更多节点。两种样式**文字都自动换行、行高随内容撑开**，长文本不会截断或溢出；布局高度估算与 DOM 行高对齐，fitView / 小地图不会偏。
- **分享链接**：工具栏「分享」把当前树快照创建为新板并复制 `/?board=xxx`；未授权/不存在的板显示门页。
- **MCP / 连接 AI**：`/api/mcp?board=xxx` 暴露 11 个工具；Claude Desktop 用 `mcp-remote` 连，面板自动生成带 `--header Authorization: Bearer ...` 的配置；支持 `undo_last_ai_change`。
- **真加密的 PIN 锁**：卡片原文用 PIN 派生的 AES-256-GCM 密钥加密进 `.data/vault/`，板上文件只留 `••••••••`；PIN 与密钥都不落盘，服务端也无法单独还原。会话解锁时明文**只放浏览器内存**，板上与推送给服务端的树仍只有占位符；永久解除才把明文写回板上并销毁密文。
- **移动端**：底部 5 个视图 tab、工具栏「更多」菜单、窄屏下 React Flow 控件缩放、触摸高亮去除。

---

## 数据分层（重要）

| 层 | 存哪 | 随分享链接出去 | 说明 |
|---|---|---|---|
| 板数据 `TreeState` | 服务端 `.data/boards/{id}.json` | 是 | 一个链接 = 一块板，MCP 只作用于指定板 |
| 活动历史 | `.data/boards/{id}.activity.json` | 是 | 每板最多 200 条 |
| 账号 / 会话 / 板权限 / AI 连接 | `.data/identity.json` | 否（但决定谁能看） | 密码 scrypt 加盐哈希 |
| 加密卡片原文 | `.data/vault/{board}__{node}.json` | 否 | 密文 + salt/iv/tag，不含 PIN |
| Today 火焰 | 浏览器 localStorage | **否** | 只留在你的浏览器里 |
| Inbox | 浏览器 localStorage | **否** | 个人倒空层，不随板分享 |
| 锁标记 / 会话解锁 / 会话明文 | 浏览器内存 | **否** | 刷新后需重新输 PIN，明文不写回板上 |

个人层刻意不写服务端、不进 MCP、不随分享链接出去。

---

## API

| 端点 | 方法 | 用途 |
|---|---|---|
| `/api/board?board=id` | GET / POST | 读取 / 推送整棵树；无权限 403，不存在 404 |
| `/api/boards` | GET / POST | 板列表 / 创建分享板 |
| `/api/activity?board=id` | GET | 最近活动（默认 60 条） |
| `/api/mcp?board=id` | POST / GET | JSON-RPC 2.0；`Authorization: Bearer pxk_…` 决定 read/edit |
| `/api/auth` | GET / POST | 当前用户 / signup、signin、signout |
| `/api/access?board=id` | GET / POST | 权限视图；claim、visibility、member、connect-ai、revoke-ai |
| `/api/vault?board=id` | GET / POST | 加密卡片列表；seal / open / destroy |
| `/api/presence?board=id&client=c` | GET / POST | SSE 流（hello / presence / board）；上报光标或离开 |

MCP 工具：`read_plan`、`add_branch`、`add_task`、`complete_task`、`uncomplete_task`、`rename_node`、`move_node`、`delete_node`、`paste_plan`、`clear_done`、`undo_last_ai_change`。

Claude Desktop 配置（「连接 AI」面板会自动生成并带上当前板与令牌）：

```json
{
  "mcpServers": {
    "trelia": {
      "command": "npx",
      "args": ["mcp-remote", "http://localhost:3000/api/mcp?board=default"]
    }
  }
}
```

---

## 目录结构

```
src/
  app/
    page.tsx                  # 主页面：五个视图 + 所有弹窗/抽屉/实时层接线
    globals.css               # 纸感主题、React Flow 覆盖、动画、窄屏适配
    api/{board,boards,activity,mcp,auth,access,vault,presence}/route.ts
  components/                 # 视图、弹窗、卡片、工具栏、命令面板、权限面板等
  lib/
    tree.ts                   # 不可变树操作纯函数（核心）
    layout.ts                 # 横向树布局 + 两套密度
    storage.ts                # 个人层 localStorage 键 + 旧品牌键迁移
    parse.ts                  # 粘贴解析（7 种策略）+ 并入
    flames.ts / inbox.ts / diffTree.ts / lockUI.ts
    mcp.ts / tools.ts / toolRunner.ts
    identity.ts               # 账号、角色、可见性、AI 连接
    vault.ts                  # AES-256-GCM 保险箱
    presence.ts               # SSE 在场与广播
    boardStore.ts             # 按板 ID 的文件持久化 + 活动 + AI 快照
    useBoardSync.ts / useRealtime.ts / useIdentity.ts / useVaultSync.ts
    useHotkeys.ts / platform.ts / useDragPanel.ts
  store/
    useTreeStore.ts           # 板内 UI 状态
    useFlameStore.ts / useInboxStore.ts / useLockStore.ts   # 个人层
check.mjs                     # 静态接线检查（不存在的模块/导出/事件监听）
smoke*.mjs / run-team.mjs     # 10 套冒烟测试（run-team 以 PX_MODE=team 启动）
ts-hook.mjs / ts-resolve-hook.mjs / test-stubs/   # 让 Node 直接跑 TS 的测试基础设施
```

---

## 已知限制（诚实清单）

1. **AI 连接不是完整 OAuth 2.0**：用本地 Bearer 令牌 + 显式批准实现「Read 默认 / Edit 需批准 / 可撤销」，没有授权码流程、PKCE、刷新令牌或第三方 IdP。ChatGPT 官方连接器那套授权流程未做。
2. **实时协作是单机 SSE**：状态挂在进程内存，多实例 / Serverless 部署不共享；有光标与在线人数。
3. **板数据存本地文件**，非数据库；适合本地单人或小团队，不适合高并发。
4. **Today / Inbox 是纯前端 localStorage**，换浏览器或清缓存会丢；未做服务端同步。
5. **PIN 锁无法找回**：忘了 PIN 就解不开那张卡（这是加密本身的性质，不是 bug）。会话解锁的明文只在内存里，刷新后需重新输 PIN；已加密的卡片在会话解锁状态下也不能编辑，需先永久解锁。
6. **协作仍是后写覆盖**：有实时光标与在线人数，但两人同时改同一棵树没有 CRDT 合并，后推的那份会覆盖前一份。
7. **口述输入（语音）、连续打卡火焰游戏化、Agent 团队、文件附件、卡片封面/标签/状态**未实现。
8. 界面按桌面优先设计，窄屏用底部导航 + 更多菜单覆盖主要操作，但未做专门的平板手势与拖拽适配。
9. 开发环境中 `.next` 缓存偶尔会造成奇怪的编译报错；遇到时删除 `.next` 后重新 `npm run dev`。

---

## 设计语言

Trelia 的名字来自 trellis（棚架）——想法顺着结构攀爬生长，这也是标语 `Give your thoughts something to grow on.` 与 `Five views. One tree.` 的由来：一个词就能开长，同一棵树在 Tree 计划树 / List 大纲 / Board 看板 / Today / Inbox 五种视图之间切换，数据不搬家。

产品设定贯穿其中：Inbox → Home → Today → Board 的闭环、「连接只作用于选中的一块板、Read 默认 / Edit 显式批准、可撤销 AI 最近一次改动」、「一个链接 = 一块板，读者自由打开、编辑者留痕」及 "Lock sensitive cards with a PIN"。

---

## 开源协议

本项目采用 [GNU General Public License v3.0](LICENSE) 开源发布。

你可以自由使用、修改、分发本项目，但**衍生作品必须同样以 GPLv3 开源**，且需保留版权声明与协议文本。详见 [LICENSE](LICENSE) 与 <https://www.gnu.org/licenses/gpl-3.0.html>。
