import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { businessUserName } from "@/lib/business-rows";
import { formatDay } from "@/lib/format";
import type { Reconciliation } from "@/lib/types/reconciliations";
import type { RecordEvent } from "@/lib/types/record-events";
import { fill, workspace } from "./content";

export function ReturnedNote({ rec, events }: { rec: Reconciliation; events: RecordEvent[] }) {
  const { rows } = useBusinessRows();
  const reopened = (rec.reopen_reason ?? "") !== "";
  const note = reopened ? rec.reopen_reason : rec.return_note;
  if (!note) return null;
  const event = events.find((row) => row.event_type === (reopened ? "REOPENED" : "RETURNED"));
  const owner = businessUserName(rows, event?.actor_id);
  const date = event ? formatDay(event.created_at.slice(0, 10)) : "";
  return (
    <div role="status" data-slot="returned-note" className="flex flex-col gap-1 rounded-lg border border-chart-3/40 bg-chart-3/10 p-3 text-sm">
      <p className="font-medium">{fill(reopened ? workspace.reopenedBanner : workspace.returnedBanner.title, { owner, date })}</p>
      <p data-slot="return-note" className="whitespace-pre-wrap wrap-anywhere">{`"${note}"`}</p>
    </div>
  );
}
