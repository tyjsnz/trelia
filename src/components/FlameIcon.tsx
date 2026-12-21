"use client";

import clsx from "clsx";

/** 小火焰：实心=已点燃，线框=未点燃 */
export function FlameIcon({ lit, className }: { lit?: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 12 14"
      className={clsx("h-3 w-3", className)}
      fill={lit ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden
    >
      <path d="M6 1.2c.9 2 2.7 3.1 2.7 5.6 0 .7-.2 1.3-.5 1.8.2-1.7-.6-2.7-1.6-3.6.2 1.9-.9 2.6-1.8 3.7-.7.9-1 1.7-1 2.5 0 1.6 1.4 2.6 3.2 2.6 2 0 3.5-1.3 3.5-3.3 0-2.7-2-4.4-3-6.4-.5 1-1.1 1.5-1.9 2 .2-1.6.2-3.2.4-4.9z" />
    </svg>
  );
}
