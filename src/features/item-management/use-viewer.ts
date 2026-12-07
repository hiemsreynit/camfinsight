"use client";

import { useViewer as useSharedViewer, type Viewer as SharedViewer } from "@/components/layout/use-viewer";
import { canAccess } from "@/lib/permissions";

export type Viewer = SharedViewer & {
  canWriteCatalog: boolean;
};

export function useViewer(wantedBranch: string | null): Viewer {
  const viewer = useSharedViewer(wantedBranch);
  return { ...viewer, canWriteCatalog: canAccess(viewer.user, "item_catalog") };
}
