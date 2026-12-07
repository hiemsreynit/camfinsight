"use client";

import { useState } from "react";

export function useStickyList(key: string, compute: () => string[]): string[] {
  const [held, setHeld] = useState(() => ({ key, ids: compute() }));
  if (held.key !== key) {
    const next = { key, ids: compute() };
    setHeld(next);
    return next.ids;
  }
  return held.ids;
}
