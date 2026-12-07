import { OwnerGate } from "@/components/layout/owner-gate";

export const instant = false;

export default function CategoriesLayout({ children }: LayoutProps<"/financial-records/categories">) {
  return <OwnerGate area="financial_categories">{children}</OwnerGate>;
}
