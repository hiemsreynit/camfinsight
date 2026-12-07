"use client";

import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { useViewer as useSharedViewer, type Viewer as SharedViewer } from "@/components/layout/use-viewer";
import { canAccess } from "@/lib/permissions";

export type Viewer = SharedViewer & {
  canAdminCustomers: boolean;
  rate: number;
};

export function useViewer(wantedBranch: string | null): Viewer {
  const viewer = useSharedViewer(wantedBranch);
  const { rows } = useBusinessRows();
  return { ...viewer, canAdminCustomers: canAccess(viewer.user, "customer_admin"), rate: rows.business.exchange_rate };
}
