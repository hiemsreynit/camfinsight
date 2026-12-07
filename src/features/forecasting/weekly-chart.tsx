"use client";

import { Area, CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceDot, ReferenceLine, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { formatDayMonth } from "@/lib/format";
import { formatMoney, shortMoney } from "@/lib/money";
import { fill, overview } from "./content";
import type { WeekPoint } from "./forecast-math";

const config = {
  recorded: { label: overview.recorded, color: "var(--chart-1)" },
  expected: { label: overview.expectedLine, color: "var(--chart-1)" },
  band: { label: overview.likelyRange, color: "var(--chart-1)" },
} satisfies ChartConfig;

const dayLabel = (day: string) => formatDayMonth(`${day}T12:00:00+07:00`);

/** "Peak week · $4.6k · 9 Dec", shown above the chart so it never runs off its edge */
export const peakText = (peak: WeekPoint) => fill(overview.peak, { amount: shortMoney(peak.expected ?? 0), date: dayLabel(peak.start) });

export default function WeeklyChart({ points, peak }: { points: WeekPoint[]; peak: WeekPoint | null }) {
  const data = points.map((p) => ({ ...p, label: dayLabel(p.start) }));
  const firstForecast = data.find((p) => p.recorded === null);
  const lastLabel = data.at(-1)?.label;
  return (
    <ChartContainer config={config} aria-hidden="true" className="h-72 w-full" style={{ aspectRatio: "auto" }}>
      <ComposedChart data={data} accessibilityLayer={false} margin={{ left: 0, right: 16, top: 28 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={28} />
        <YAxis width={52} tickLine={false} axisLine={false} domain={[0, "auto"]} tickFormatter={(value: number) => shortMoney(value)} />
        {firstForecast && lastLabel ? (
          <>
            <ReferenceArea x1={firstForecast.label} x2={lastLabel} fill="var(--color-band)" fillOpacity={0.04} />
            <ReferenceLine x={firstForecast.label} stroke="var(--border)" label={{ value: overview.forecastSide, position: "insideTopLeft", fill: "var(--primary)", fontSize: 11, dy: -22 }} />
            <ReferenceLine x={firstForecast.label} stroke="none" label={{ value: overview.recorded, position: "insideTopRight", fill: "var(--muted-foreground)", fontSize: 11, dy: -22 }} />
          </>
        ) : null}
        <ChartTooltip
          cursor={false}
          content={
            <ChartTooltipContent
              labelFormatter={(_, payload) => fill(overview.weekOf, { date: payload?.[0]?.payload?.label ?? "" })}
              formatter={(value, name) => (
                <div className="flex w-full items-center justify-between gap-4">
                  <span className="text-muted-foreground">{name === "band" ? overview.likelyRange : name === "recorded" ? overview.recorded : overview.expectedLine}</span>
                  <span className="font-numeric font-medium tabular-nums">
                    {Array.isArray(value) ? `${formatMoney(Number(value[0]))} – ${formatMoney(Number(value[1]))}` : formatMoney(Number(value))}
                  </span>
                </div>
              )}
            />
          }
        />
        <Area dataKey="band" name="band" type="monotone" stroke="var(--color-band)" strokeOpacity={0.35} strokeDasharray="2 3" fill="var(--color-band)" fillOpacity={0.12} isAnimationActive={false} />
        <Line dataKey="recorded" name="recorded" type="monotone" stroke="var(--color-recorded)" strokeWidth={2} dot={false} isAnimationActive="auto" animationDuration={500} />
        <Line dataKey="expected" name="expected" type="monotone" stroke="var(--color-expected)" strokeWidth={2} strokeDasharray="6 4" dot={false} isAnimationActive="auto" animationDuration={500} />
        {peak && peak.expected !== null ? <ReferenceDot x={dayLabel(peak.start)} y={peak.expected} r={4} fill="var(--color-expected)" stroke="var(--background)" strokeWidth={2} /> : null}
      </ComposedChart>
    </ChartContainer>
  );
}

/** The chart's figures for screen readers and anyone who prefers a table */
export function WeeklyTable({ points }: { points: WeekPoint[] }) {
  return (
    // `sr-only` on a div: a table ignores its clipping and would widen the page
    <div className="sr-only">
    <table>
      <caption>{overview.chartTable}</caption>
      <thead>
        <tr>
          <th scope="col">{fill(overview.weekOf, { date: "" })}</th>
          <th scope="col">{overview.recorded}</th>
          <th scope="col">{overview.expectedLine}</th>
          <th scope="col">{overview.likelyRange}</th>
        </tr>
      </thead>
      <tbody>
        {points.map((p) => (
          <tr key={p.start}>
            <th scope="row">{dayLabel(p.start)}</th>
            <td>{p.recorded === null ? "—" : formatMoney(p.recorded)}</td>
            <td>{p.recorded === null && p.expected !== null ? formatMoney(p.expected) : "—"}</td>
            <td>{p.band ? `${formatMoney(p.band[0])} – ${formatMoney(p.band[1])}` : "—"}</td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}
