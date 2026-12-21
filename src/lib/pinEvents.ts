"use client";

export interface PinRequest {
  action: "set" | "verify";
  boardId: string;
  nodeId: string;
  unlockPermanent?: boolean;
}

/** 请求唤起 PIN 弹窗（页面只挂一个 PinModal 实例） */
export function requestPin(detail: PinRequest) {
  window.dispatchEvent(new CustomEvent("px:pin", { detail }));
}
