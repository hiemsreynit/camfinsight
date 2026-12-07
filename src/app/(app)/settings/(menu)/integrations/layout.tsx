import { OwnerGate } from "@/components/layout/owner-gate";

export const instant = false;

export default function IntegrationsLayout({ children }: LayoutProps<"/settings/integrations">) {
  return <OwnerGate area="integrations">{children}</OwnerGate>;
}
