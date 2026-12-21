"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * 让弹窗可以用标题栏拖动，内容过长时可以挪开看被遮住的部分。
 * 偏移量做了视口约束，避免把面板整个拖出屏幕找不回来。
 */
export function useDragPanel() {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const origin = useRef<{ px: number; py: number; x: number; y: number } | null>(null);

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      // 只响应主键，且不要从按钮/输入框起拖
      if (e.button !== 0) return;
      const tag = (e.target as HTMLElement).tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON") return;
      origin.current = { px: e.clientX, py: e.clientY, x: offset.x, y: offset.y };
      e.preventDefault();
    },
    [offset.x, offset.y]
  );

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const o = origin.current;
      if (!o) return;
      const maxX = Math.max(120, window.innerWidth / 2 - 80);
      const maxY = Math.max(120, window.innerHeight / 2 - 60);
      const x = Math.max(-maxX, Math.min(maxX, o.x + e.clientX - o.px));
      const y = Math.max(-maxY, Math.min(maxY, o.y + e.clientY - o.py));
      setOffset({ x, y });
    };
    const up = () => {
      origin.current = null;
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, []);

  return { offset, onPointerDown };
}
