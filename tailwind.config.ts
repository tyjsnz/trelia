import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        // 纸感底色 + 近黑墨色，克制的中性色阶
        canvas: "#f4f4f1",
        card: "#ffffff",
        ink: "#191919",
        soft: "#6b6b66",
        muted: "#9a9a94",
        line: "#e3e3dd",
        lineStrong: "#cdcdc5",
        hover: "#fafaf7",
        accent: "#1c1c1a",
        check: "#2e7d5b",
        warm: "#d94f30",
      },
      fontFamily: {
        sans: [
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
        serif: ["ui-serif", "Georgia", "Times New Roman", "serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      fontSize: {
        "2xs": ["10px", "14px"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(0,0,0,0.04)",
        lift: "0 4px 14px -2px rgba(0,0,0,0.10), 0 0 0 1px rgba(0,0,0,0.06)",
        panel: "0 12px 40px -8px rgba(0,0,0,0.18), 0 0 0 1px rgba(0,0,0,0.06)",
      },
      borderRadius: {
        card: "8px",
      },
      transitionTimingFunction: {
        swift: "cubic-bezier(0.16, 1, 0.3, 1)",
      },
    },
  },
  plugins: [],
};
export default config;
