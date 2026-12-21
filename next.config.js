/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // 2026-12-20 发布加固：不暴露 X-Powered-By: Next.js 版本信息
  poweredByHeader: false,
  // 2026-12-20 发布加固：基础安全响应头（不加 CSP，避免与内联脚本/SSE 冲突）
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
