import type { WebViewRef } from "nsh";

let current: WebViewRef | null = null;

/** Remembers the ComfyUI web view so other panels can drive its canvas. */
export function setWebView(ref: WebViewRef | null) {
  current = ref;
}

export function getWebView(): WebViewRef | null {
  return current;
}
