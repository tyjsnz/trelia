// 跨平台：在 ts-hook 已注册的进程里切到 PX_MODE=team，再跑团队模式测试
process.env.PX_MODE = "team";
await import("./smoke-team.mjs");
