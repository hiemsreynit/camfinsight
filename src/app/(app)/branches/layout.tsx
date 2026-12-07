import { OwnerGate } from "@/components/layout/owner-gate";

export const instant = false;

export default function BranchesLayout({ children }: LayoutProps<"/branches">) {
  return <OwnerGate>{children}</OwnerGate>;
}
