import { OwnerGate } from "@/components/layout/owner-gate";

export const instant = false;

export default function InvoiceTemplateLayout({ children }: LayoutProps<"/settings/invoices">) {
  return <OwnerGate area="business_settings">{children}</OwnerGate>;
}
