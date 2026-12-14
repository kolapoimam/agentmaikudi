"use client";
import { useEffect, useRef, useState } from "react";

export function usePoll<T>(url: string | null, intervalMs: number | ((data: T | null) => number)) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dataRef = useRef<T | null>(null);

  useEffect(() => {
    if (!url) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const res = await fetch(url, { cache: "no-store" });
        const j = await res.json().catch(() => ({ error: "Something went wrong on our side. Try again in a moment." }));
        if (!res.ok) throw new Error(j.error ?? "Could not load");
        if (!stopped) {
          dataRef.current = j;
          setData(j);
          setError(null);
        }
      } catch (e) {
        if (!stopped) setError(e instanceof Error ? e.message : "Could not load");
      }
      if (!stopped) {
        const next = typeof intervalMs === "function" ? intervalMs(dataRef.current) : intervalMs;
        if (next > 0) timer = setTimeout(tick, next);
      }
    };
    tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [url]); // eslint-disable-line react-hooks/exhaustive-deps

  return { data, error };
}
