"use client";
import { useEffect, useRef } from "react";

/** Runs `fn` now and every `ms` while the tab is visible (and again when it becomes visible). */
export function usePolling(fn: () => void | Promise<void>, ms: number, enabled = true) {
  const ref = useRef(fn);
  useEffect(() => { ref.current = fn; });
  useEffect(() => {
    if (!enabled) return;
    const tick = () => { if (document.visibilityState === "visible") ref.current(); };
    tick();
    const t = setInterval(tick, ms);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", tick); };
  }, [ms, enabled]);
}
