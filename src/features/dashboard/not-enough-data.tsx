import { ChartColumnIcon } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { fill, header, notEnough } from "./content";
import { DashboardHeader } from "./dashboard-header";

export function NotEnoughData({ branchName }: { branchName: string }) {
  return (
    <>
      <DashboardHeader title={header.title} subtitle="" />
      <div data-slot="not-enough-data" className="rounded-xl border bg-card">
        <EmptyState icon={<ChartColumnIcon />} title={fill(notEnough.text, { branch: branchName })} />
      </div>
    </>
  );
}
