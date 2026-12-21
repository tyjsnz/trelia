import type { Metadata } from "next";
import { redirect } from "next/navigation";

// 2026-12-20 项目首页：介绍 + 系统入口。带 ?board= 的旧分享链接直接转进系统，
// 保证 README 里「/?board=xxx」的分享格式继续有效。
export const metadata: Metadata = {
  title: "Trelia — Give your thoughts something to grow on",
  description:
    "把杂乱想法变成「目标 → 分支 → 任务」的计划树，五种视图随需切换，AI 通过 MCP 直接读写你的计划板。",
};

/** 公开演示账号：部署时在服务器上注册同名账号即可，密码即明文展示给访客 */
const DEMO = { name: "demo", pass: "demo1234" };

const FEATURES: { title: string; desc: string }[] = [
  {
    title: "一个词也是计划",
    desc: "输入一句话就开长。想法顺着结构长成「目标 → 分支 → 任务」的树，Enter 加同级、Tab 缩进，全键盘操作。",
  },
  {
    title: "五种视图，同一个工具",
    desc: "Tree 计划树 / List 大纲 / Board 看板 / Today 只挑三件事 / Inbox 先倒空脑子。Ctrl+1…5 随手切，数据不搬家。",
  },
  {
    title: "Paste the mess",
    desc: "粘一段 Markdown、复选框、缩进清单或 ChatGPT 的回答，7 种策略自动拆成层级，可替换也可并入当前计划。",
  },
  {
    title: "AI 直连计划板",
    desc: "MCP 暴露 11 个工具，Claude 读得懂也改得动。Read 默认、Edit 需在权限面板显式批准、可随时撤销最近一次 AI 改动。",
  },
  {
    title: "协作与权限",
    desc: "实时光标与在线人数，板权限分 owner / editor / reader，按名字邀请或开放链接只读，只读角色的推送会被服务端拒掉。",
  },
  {
    title: "敏感卡片真加密",
    desc: "PIN 派生 AES-256-GCM 密钥，卡片原文加密进保险箱，板上只留 ••••••••。PIN 与密钥都不落盘，服务端也无法单独还原。",
  },
];

export default function IntroPage({
  searchParams,
}: {
  searchParams: { board?: string | string[] };
}) {
  // 旧分享链接：/?board=xxx 直接进系统
  const raw = searchParams.board;
  const board = Array.isArray(raw) ? raw[0] : raw;
  if (board) redirect(`/app?board=${encodeURIComponent(board)}`);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="mx-auto flex max-w-[1040px] items-center justify-between px-5 py-5">
        <div className="flex items-center gap-2">
          <div className="h-5 w-5 rounded bg-ink" />
          <span className="font-serif text-[17px] font-medium tracking-[-0.02em]">trelia</span>
          <span className="rounded bg-card px-1.5 py-0.5 text-2xs text-muted shadow-card">beta</span>
        </div>
        <a
          href="/app"
          className="rounded-[6px] border border-line bg-card px-3.5 py-1.5 text-[12.5px] font-medium text-soft transition-colors hover:border-lineStrong hover:text-ink"
        >
          进入系统
        </a>
      </header>

      <main className="mx-auto max-w-[1040px] px-5">
        {/* Hero */}
        <section className="py-12 sm:py-16">
          <p className="text-[12.5px] tracking-[0.14em] text-muted">可视化计划工具</p>
          <h1 className="mt-3 max-w-[16ch] font-serif text-[40px] leading-[1.08] tracking-[-0.035em] sm:text-[56px]">
            Give your thoughts
            <br />
            something to grow on.
          </h1>
          <p className="mt-5 max-w-[58ch] text-[14.5px] leading-[1.75] text-soft">
            把脑子里那团乱麻倒出来，Trelia 会把它长成一棵计划树。同一份数据可以在五种视图之间随手切换，
            也能让 AI 通过 MCP 直接读写——你负责想，结构交给它长。
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <a
              href="/app"
              className="rounded-[7px] bg-ink px-5 py-2.5 text-[13.5px] font-medium text-white transition-colors hover:bg-accent"
            >
              进入系统，开始计划
            </a>
            <a
              href="#demo"
              className="rounded-[7px] border border-line bg-card px-5 py-2.5 text-[13.5px] font-medium text-soft transition-colors hover:border-lineStrong hover:text-ink"
            >
              不想注册？用演示账号
            </a>
          </div>
        </section>

        {/* 特性 */}
        <section className="border-t border-line py-10">
          <h2 className="font-serif text-[19px] tracking-[-0.02em]">它能做什么</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="rounded-card border border-line bg-card p-4 shadow-card">
                <h3 className="text-[13.5px] font-medium">{f.title}</h3>
                <p className="mt-1.5 text-[12.5px] leading-[1.7] text-soft">{f.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 演示账号 */}
        <section id="demo" className="border-t border-line py-10">
          <div className="rounded-[10px] border border-line bg-card p-5 shadow-lift sm:p-6">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className="font-serif text-[19px] tracking-[-0.02em]">演示账号</h2>
              <span className="text-[12.5px] text-muted">本部署为团队模式，访问必须注册——想先看看长什么样，用这个：</span>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <code className="rounded-[6px] border border-line bg-canvas px-3 py-2 font-mono text-[13px]">
                {DEMO.name}
              </code>
              <span className="text-muted">/</span>
              <code className="rounded-[6px] border border-line bg-canvas px-3 py-2 font-mono text-[13px]">
                {DEMO.pass}
              </code>
              <a
                href="/app"
                className="rounded-[6px] bg-ink px-4 py-2 text-[12.5px] font-medium text-white transition-colors hover:bg-accent"
              >
                用它登录
              </a>
            </div>

            <ul className="mt-4 space-y-1.5 text-[12.5px] leading-[1.7] text-soft">
              <li>· 登录后进入演示板，五种视图、粘贴解析、AI 连接面板都能试。</li>
              <li>
                · <span className="text-warm">演示板是共享的</span>：多位访客同时编辑会互相覆盖，别当真用。
              </li>
              <li>· 想要自己的私有空间，点上面「进入系统」注册一个账号即可。</li>
            </ul>
          </div>
        </section>

        {/* 技术说明 */}
        <section className="border-t border-line py-10">
          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <h2 className="font-serif text-[19px] tracking-[-0.02em]">数据放哪</h2>
              <p className="mt-2 text-[12.5px] leading-[1.75] text-soft">
                板数据、账号与活动历史存在服务端本地文件；Today 火焰、Inbox、锁状态只留在你自己的浏览器里，
                不上服务端、不进 MCP、不随分享链接出去。
              </p>
            </div>
            <div>
              <h2 className="font-serif text-[19px] tracking-[-0.02em]">技术栈</h2>
              <p className="mt-2 text-[12.5px] leading-[1.75] text-soft">
                Next.js 14 · TypeScript · React Flow · Zustand · Tailwind CSS。
                无第三方服务、无外部账号体系，密码 scrypt 加盐哈希存储。
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="mx-auto max-w-[1040px] border-t border-line px-5 py-7 text-[12px] text-muted">
        Five views. One tree.
        <span className="mx-1.5 text-line">·</span>
        <span className="font-serif text-[12.5px] text-soft">trelia</span>
      </footer>
    </div>
  );
}
