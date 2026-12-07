import { OwnerGate } from "@/components/layout/owner-gate";

export const instant = false;

export default function BusinessLayout({ children }: LayoutProps<"/settings/business">) {
  return <OwnerGate area="business_settings">{children}</OwnerGate>;
}
