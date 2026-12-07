"use client";

import { useLayoutEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { MenuIcon, XIcon } from "lucide-react";
import { Toaster } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { branchScope, canAccess } from "@/lib/permissions";
import { badgeCounts } from "@/lib/finance-figures";
import { restoreSidebarCollapsed } from "@/lib/sidebar-state";
import { useCurrentUser } from "./use-current-user";
import { useFinanceRows } from "./finance-rows-provider";
import { useNavCounts } from "./nav-counts";
import { hasBranchControls } from "./nav";
import { BranchFilterControl } from "./branch-control";
import { useBusinessRows } from "./business-rows-provider";
import { shellContent as t } from "./shell-content";
import { FlashToast } from "./flash-toast";
import { Sidebar } from "./sidebar";
import { TopBar } from "./top-bar";

export function AppShell({
  children,
  bell,
  invoiceCount,
  bankingControls,
  demo = false,
}: {
  children: React.ReactNode;
  bell: React.ReactNode;
  invoiceCount: React.ReactNode;
  bankingControls?: React.ReactNode;
  /** Demo mode (sample data): the user menu offers the other demo role */
  demo?: boolean;
}) {
  const { rows } = useBusinessRows();
  const { rows: finance } = useFinanceRows();
  const user = useCurrentUser();
  const owner = canAccess(user, "branch_management");

  const [menuOpen, setMenuOpen] = useState(false);

  useLayoutEffect(restoreSidebarCollapsed, []);

  const bankingCounts = useNavCounts();
  const withControls = hasBranchControls(usePathname());

  const counts = {
    ...bankingCounts,
    branches: rows.branches.length,
    managers: rows.managers.filter((row) => !row.user.deleted_at).length, // Includes active and inactive manager statuses.
    open_invoices: invoiceCount,
    ...badgeCounts(finance, owner ? null : (user?.branch_id ?? null), canAccess(user, "reconciliation_sign_off")),
  };

  const sidebar = (onNavigate?: () => void) => (
    <Sidebar user={user} counts={counts} onNavigate={onNavigate} inSheet={onNavigate !== undefined} />
  );

  return (
    <Toaster closeLabel={t.close}>
      <FlashToast />
      <div data-app-shell className="flex min-h-screen flex-1">
        <aside data-sidebar-rail className="sticky top-0 hidden h-screen w-64 shrink-0 overflow-hidden transition-[width] duration-200 ease-out motion-reduce:transition-none lg:block rail:w-17 print:hidden">
          <div className="h-full w-64 border-r rail:w-17">{sidebar()}</div>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar
            user={user}
            bell={bell}
            demo={demo}
            bankingControls={bankingControls}
            branchControls={
              withControls ? <BranchFilterControl branches={rows.branches} showBranch={user !== null && !branchScope(user, null).locked} /> : null
            }
            menuButton={
              <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
                <SheetTrigger render={<Button variant="ghost" size="icon" aria-label={t.openMenu} className="size-10 shrink-0 lg:hidden" />}>
                  <MenuIcon aria-hidden="true" className="size-5" />
                </SheetTrigger>
                <SheetContent side="left" className="gap-0 p-0" showCloseButton={false}>
                  <SheetTitle className="sr-only">{t.product}</SheetTitle>
                  <SheetClose render={<Button variant="ghost" size="icon" aria-label={t.close} className="absolute top-3 right-3 z-10 size-10" />}>
                    <XIcon aria-hidden="true" />
                  </SheetClose>
                  {sidebar(() => setMenuOpen(false))}
                </SheetContent>
              </Sheet>
            }
          />
          <main className="min-w-0 flex-1 bg-background px-4 py-6 wrap-anywhere md:px-8 md:py-8">{children}</main>
        </div>
      </div>
    </Toaster>
  );
}
