import { Suspense } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { SessionGate } from "@/components/layout/session-gate";
import { FinanceRowsProvider } from "@/components/layout/finance-rows-provider";
import { NavCountsProvider } from "@/components/layout/nav-counts";
import { BusinessRowsProvider } from "@/components/layout/business-rows-provider";
import { AdvisorRowsProvider } from "@/features/advisor/advisor-rows-provider";
import { BankingRowsProvider } from "@/features/banking/banking-rows-provider";
import { BankingTopControls } from "@/features/banking/banking-top-controls";
import { ItemRowsProvider } from "@/features/item-management/item-rows-provider";
import { ReportRowsProvider } from "@/features/monthly-reports/report-rows-provider";
import { OpenInvoiceCount } from "@/features/sales-management/open-invoice-count";
import { SalesRowsProvider } from "@/features/sales-management/sales-rows-provider";
import { NotificationBell } from "@/features/notifications/notification-bell";
import { NotificationRowsProvider } from "@/features/notifications/notification-rows-provider";
import { IntegrationRowsProvider } from "@/features/shopify-integration/integration-rows-provider";
import { isDemoMode } from "@/lib/demo-mode";

// Protected routes wait for the server session check before rendering their content.
export const instant = false;

export default function AppLayout({ children }: LayoutProps<"/">) {
  const shell = (
    <BusinessRowsProvider>
      <FinanceRowsProvider>
        <NavCountsProvider>
          <ItemRowsProvider>
            <SalesRowsProvider>
              <BankingRowsProvider>
                <NotificationRowsProvider>
                  <AdvisorRowsProvider>
                    <ReportRowsProvider>
                      <IntegrationRowsProvider>
                          <AppShell bell={<NotificationBell />} invoiceCount={<OpenInvoiceCount />} bankingControls={<BankingTopControls />} demo={isDemoMode()}>
                            {children}
                          </AppShell>
                      </IntegrationRowsProvider>
                    </ReportRowsProvider>
                  </AdvisorRowsProvider>
                </NotificationRowsProvider>
              </BankingRowsProvider>
            </SalesRowsProvider>
          </ItemRowsProvider>
        </NavCountsProvider>
      </FinanceRowsProvider>
    </BusinessRowsProvider>
  );
  return (
    <Suspense>
      <SessionGate>{shell}</SessionGate>
    </Suspense>
  );
}
