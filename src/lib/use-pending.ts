"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

export function usePending(ms: number) {
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      busy.current = false;
      setPending(false);
    },
    [],
  );

  const run = useCallback(
    (answer: () => void | Promise<unknown>) => {
      if (busy.current) return;
      busy.current = true;
      setPending(true);
      timer.current = setTimeout(() => {
        // Render the enabled fields first, so the answer can move focus to one of them
        flushSync(() => setPending(false));
        const settled = answer();
        // An async answer (a save on the server) keeps the guard until it is done: a second click meanwhile would
        // send the same request again (a duplicate payment, sale or branch)
        if (settled instanceof Promise) void settled.finally(() => (busy.current = false));
        else busy.current = false;
      }, ms);
    },
    [ms],
  );

  return { pending, run };
}
