"use client";

import { ScreenLoad } from "@/components/shared/screen-load";
import { states } from "./content";
import type { Read } from "./use-banking-api";

export function BankingLoad<T>({
  read,
  skeleton,
  notFound,
  children,
}: {
  read: Read<T>;
  skeleton: React.ReactNode;
  /** Shown on a 404; without it a 404 reads as a load error */
  notFound?: React.ReactNode;
  children: (data: T) => React.ReactNode;
}) {
  const { state, result, retry } = read;
  if (state === "ready" && result?.status === 404 && notFound) return <>{notFound}</>;
  const data = result?.body.data ?? null;
  return (
    <ScreenLoad state={state === "ready" && data === null ? "error" : state} skeleton={skeleton} errorText={states.loadFailed} retryLabel={states.tryAgain} onRetry={retry}>
      {data === null ? null : children(data)}
    </ScreenLoad>
  );
}
