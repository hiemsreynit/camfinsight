import { BuildingIcon, CalendarIcon, CircleDollarSignIcon } from "lucide-react";
import { formatDate, formatDateRange } from "@/lib/format";
import type { ModelResponse } from "@/lib/types/ai-chat";
import { answer, fill } from "./content";
import { hasUsdTotals } from "./rules";

const chip = "inline-flex h-6 max-w-full items-center gap-1.5 rounded-full bg-muted px-2.5 text-xs text-muted-foreground [&_svg]:size-3.5 [&_svg]:shrink-0";

export function AnswerChips({ response }: { response: ModelResponse }) {
  const period = response.period;
  return (
    <div data-slot="answer-chips" className="flex flex-wrap gap-2">
      <span data-chip="scope" className={chip}>
        <BuildingIcon aria-hidden="true" />
        {response.scope_label}
      </span>
      {period ? (
        <span data-chip="period" className={chip}>
          <CalendarIcon aria-hidden="true" />
          {period.from === period.to ? fill(answer.asOf, { date: formatDate(period.from) }) : formatDateRange(period.from, period.to)}
        </span>
      ) : null}
      {hasUsdTotals(response) ? (
        <span data-chip="usd" className={chip}>
          <CircleDollarSignIcon aria-hidden="true" />
          {answer.usdTotals}
        </span>
      ) : null}
    </div>
  );
}
