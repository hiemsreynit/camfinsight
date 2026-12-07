import { ChangeIndicator } from "@/components/shared/change-indicator";
import { Money } from "@/components/shared/money";
import type { ModelResponse } from "@/lib/types/ai-chat";
import { answer, fill } from "./content";
import { equivalentLine } from "./rules";

export function AnswerHighlights({ response }: { response: ModelResponse }) {
  if (response.highlights.length === 0) return null;
  return (
    <ul data-slot="answer-highlights" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {response.highlights.map((highlight) => (
        <li key={highlight.label} data-slot="highlight" className="flex min-w-0 flex-col gap-1 rounded-lg border bg-background p-3">
          <span className="text-xs text-muted-foreground">{highlight.label}</span>
          <Money amount={highlight.value} currency={highlight.currency} className="text-xl font-semibold" />
          <span data-slot="highlight-equivalent" className="font-numeric text-xs text-muted-foreground tabular-nums">
            {equivalentLine(highlight.value, highlight.currency, response.exchange_rate)}
          </span>
          {highlight.change ? (
            <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <ChangeIndicator change={highlight.change.percent} rise={highlight.rise_is_bad ? "bad" : "good"} />
              {fill(answer.against, { against: highlight.change.against })}
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
