"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircleIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";

export type LoadState = "loading" | "error" | "ready";

export function useScreenLoad({ ms = 0, failed = false }: { ms?: number; failed?: boolean } = {}) {
  const [state, setState] = useState<LoadState>(() => (failed ? "error" : ms > 0 ? "loading" : "ready"));
  const answered = useRef(ms === 0);

  useEffect(() => {
    if (answered.current) return;
    const timer = setTimeout(() => {
      answered.current = true;
      setState(failed ? "error" : "ready");
    }, ms);
    return () => clearTimeout(timer);
  }, [failed, ms, state]);

  /** Goes back to loading, then answers again. The caller drops its error trigger (`router.replace`). */
  const retry = useCallback(() => {
    answered.current = false;
    setState("loading");
  }, []);

  return { state: failed ? "error" : state, retry };
}

export function ScreenLoad({
  state,
  skeleton,
  errorText,
  errorHint,
  retryLabel,
  onRetry,
  children,
}: {
  state: LoadState;
  skeleton: React.ReactNode;
  errorText: string;
  errorHint?: string;
  retryLabel: string;
  onRetry: () => void;
  children: React.ReactNode;
}) {
  if (state === "loading") return <div aria-busy="true">{skeleton}</div>;
  if (state === "error") {
    return (
      <EmptyState icon={<AlertCircleIcon />} title={errorText} text={errorHint}>
        <Button type="button" variant="outline" className="h-10 px-4" onClick={onRetry}>
          {retryLabel}
        </Button>
      </EmptyState>
    );
  }
  // `contents` keeps the children direct items of the page's layout; `app-stagger` rises them in turn
  return <div className="app-stagger contents">{children}</div>;
}
