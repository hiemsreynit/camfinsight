import { formatDateTime } from "@/lib/format";
import { billDetails } from "./content";

export type HistoryEntry = { id: string; title: string; by: string | null; at: string; detail?: string | null };

export function HistoryCard({ title, entries, help, empty }: { title: string; entries: HistoryEntry[]; help?: string; empty?: string }) {
  return (
    <section data-slot="history-card" className="flex flex-col gap-4 rounded-xl border bg-card p-5">
      <div>
        <h2 className="text-base font-semibold">{title}</h2>
        {help ? <p className="text-sm text-muted-foreground">{help}</p> : null}
      </div>
      {entries.length === 0 && empty ? <p className="text-sm text-muted-foreground">{empty}</p> : null}
      <ol className="flex flex-col gap-4">
        {entries.map((entry) => (
          <li key={entry.id} data-slot="history-entry" className="flex flex-col gap-0.5 border-l-2 border-primary/30 pl-3 wrap-anywhere">
            <span className="text-sm font-medium">{entry.title}</span>
            <span className="text-xs text-muted-foreground">{`${entry.by ?? billDetails.system} · ${formatDateTime(entry.at)}`}</span>
            {entry.detail ? <span className="text-xs text-muted-foreground">{entry.detail}</span> : null}
          </li>
        ))}
      </ol>
    </section>
  );
}
