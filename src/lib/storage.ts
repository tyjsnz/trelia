"use client";

/** 个人层（Today 火焰 / Inbox）localStorage 键的统一前缀 */
export const PERSONAL_PREFIX = "trelia";

export function personalKey(suffix: string): string {
  return `${PERSONAL_PREFIX}:${suffix}`;
}
