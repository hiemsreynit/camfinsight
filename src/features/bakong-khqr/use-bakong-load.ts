"use client";

import { useCallback, useEffect, useState } from "react";
import type { LoadState } from "@/components/shared/screen-load";
import type { Branch } from "@/lib/types/business-and-branches";
import type { BakongConnection } from "@/lib/types/khqr";
import { loadBakongAction } from "./actions";

/** The page's load: the connection and the branches it names */
export function useBakongLoad() {
  const [connection, setConnection] = useState<BakongConnection | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [state, setState] = useState<LoadState>("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    void loadBakongAction().then((answer) => {
      if (!current) return;
      if (answer.ok) {
        setConnection(answer.data.connection);
        setBranches(answer.data.branches);
      }
      setState(answer.ok ? "ready" : "error");
    });
    return () => {
      current = false;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setState("loading");
    setAttempt((count) => count + 1);
  }, []);

  return { state, connection, setConnection, branches, retry };
}
