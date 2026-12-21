// 2026-12-20 生产常驻配置：绑 127.0.0.1:3010，只经 nginx 对外（3000 被 docker 占用）
// PX_MODE=team：公网部署必须强制登录，否则任何人可读写所有板
// 2026-12-21 开源清理：路径不再硬编码，cwd 用 __dirname，日志目录走 TRELIA_LOG_DIR
const path = require("path");

// 日志目录：不设则交给 pm2 默认的 ~/.pm2/logs；部署时用 TRELIA_LOG_DIR=/var/log/trelia 指定
const logDir = process.env.TRELIA_LOG_DIR;

module.exports = {
  apps: [
    {
      name: "trelia",
      cwd: __dirname,
      script: "node_modules/next/dist/bin/next",
      args: "start -p 3010 -H 127.0.0.1",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      max_memory_restart: "512M",
      env: {
        NODE_ENV: "production",
        PX_MODE: "team",
      },
      ...(logDir && {
        error_file: path.join(logDir, "trelia-error.log"),
        out_file: path.join(logDir, "trelia-out.log"),
      }),
      merge_logs: true,
      time: true,
    },
  ],
};
