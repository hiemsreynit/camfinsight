"use client";

import { Fragment } from "react";
import { useRouter } from "next/navigation";

export function Fresh({ children }: { children: React.ReactNode }) {
  const { bfcacheId } = useRouter();
  return <Fragment key={bfcacheId}>{children}</Fragment>;
}
