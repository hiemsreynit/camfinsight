"use client";

import { useViewer as useSharedViewer, type Viewer as SharedViewer } from "@/components/layout/use-viewer";
import { canAccess } from "@/lib/permissions";

export type Viewer = SharedViewer & {
  canSeeOverview: boolean;
  canManageCategories: boolean;
  canCancelBill: boolean;
  canSignOff: boolean;
};

export function useViewer(wantedBranch: string | null): Viewer {
  const viewer = useSharedViewer(wantedBranch);
  return {
    ...viewer,
    canSeeOverview: canAccess(viewer.user, "financial_overview"),
    canManageCategories: canAccess(viewer.user, "financial_categories"),
    canCancelBill: canAccess(viewer.user, "bill_cancel"),
    canSignOff: canAccess(viewer.user, "reconciliation_sign_off"),
  };
}
