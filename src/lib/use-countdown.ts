"use client";

import { useCallback, useEffect, useState } from "react";

export function useCountdown() {
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (endsAt === null) return;
    const left = () => Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
    const timer = setInterval(() => {
      const next = left();
      setSeconds(next);
      if (next === 0) {
        setEndsAt(null);
        clearInterval(timer);
      }
    }, 250);
    return () => clearInterval(timer);
  }, [endsAt]);

  const start = useCallback((from: number) => {
    if (from <= 0) {
      setEndsAt(null);
      setSeconds(0);
      return;
    }
    setSeconds(from);
    setEndsAt(Date.now() + from * 1000);
  }, []);

  const stop = useCallback(() => start(0), [start]);

  return { seconds, running: seconds > 0, start, stop };
}
