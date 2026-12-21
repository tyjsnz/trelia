import type { Metadata } from "next";
import "@/app/globals.css";

export const metadata: Metadata = {
  title: "Trelia — Visual Planner",
  description: "Give your thoughts something to grow on. 把杂乱想法变成可视化计划树，五视图切换，AI 可接入。",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
