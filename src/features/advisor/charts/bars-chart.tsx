"use client";

import { useEffect, useRef, useState } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { formatMoney, shortMoney } from "@/lib/money";

const NARROW_BELOW = 560;
const HORIZONTAL_FROM = 3;
const NAME_WIDTH = 104;
const LINE_CHARS = 15;
const BAND = 26;
/** About how wide one character of an 11px axis label is */
const CHAR_PX = 6.5;

/** The name in at most two lines of `LINE_CHARS`, the second cut with an ellipsis */
function wrapName(name: string): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of name.split(" ")) {
    if (line !== "" && `${line} ${word}`.length > LINE_CHARS) {
      lines.push(line);
      line = word;
    } else {
      line = line === "" ? word : `${line} ${word}`;
    }
  }
  lines.push(line);
  if (lines.length <= 2) return lines;
  const rest = lines.slice(1).join(" ");
  return [lines[0], rest.length > LINE_CHARS ? `${rest.slice(0, LINE_CHARS - 1)}…` : rest];
}

function NameTick({ x = 0, y = 0, payload }: { x?: number; y?: number; payload?: { value?: string } }) {
  const lines = wrapName(String(payload?.value ?? ""));
  return (
    <text x={x - 6} y={y - ((lines.length - 1) * 12) / 2} textAnchor="end" className="fill-muted-foreground" fontSize={11}>
      {lines.map((line, index) => (
        <tspan key={index} x={x - 6} dy={index === 0 ? 4 : 12}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

export default function BarsChart({
  data,
  series,
  money,
}: {
  data: Record<string, string | number>[];
  series: { key: string; label: string; colour: string }[];
  money: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(Infinity);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  // Upright bars only while every name fits under its bar; otherwise the names sit on the left, wrapped, as on phones.
  // Seen live: seven item names ("Iced Coffee Bottle 250ml") ran into each other under upright bars.
  const longestName = Math.max(0, ...data.map((row) => String(row.label ?? "").length));
  const slot = (width - (money ? 48 : 32) - 8) / Math.max(1, data.length);
  const crowded = longestName * CHAR_PX > slot - 8;
  const lying = data.length >= HORIZONTAL_FROM && (width < NARROW_BELOW || crowded);
  const config = Object.fromEntries(series.map((item) => [item.key, { label: item.label, color: item.colour }])) satisfies ChartConfig;
  const axis = (value: number) => (money ? shortMoney(value) : String(value));
  const tooltip = (
    <ChartTooltip
      cursor={false}
      content={
        <ChartTooltipContent
          formatter={(value, name) => (
            <div className="flex w-full items-center justify-between gap-4">
              <span className="text-muted-foreground">{config[name as keyof typeof config]?.label}</span>
              <span className="font-numeric font-medium tabular-nums">{money ? formatMoney(Number(value)) : String(value)}</span>
            </div>
          )}
        />
      }
    />
  );
  const bars = series.map((item) => (
    <Bar key={item.key} dataKey={item.key} fill={`var(--color-${item.key})`} radius={lying ? [0, 4, 4, 0] : [4, 4, 0, 0]} isAnimationActive="auto" animationDuration={500} />
  ));
  return (
    <div ref={box} className="w-full">
      {lying ? (
        <ChartContainer config={config} aria-hidden="true" className="w-full" style={{ aspectRatio: "auto", height: data.length * (series.length * BAND + 14) + 28 }}>
          <BarChart data={data} layout="vertical" accessibilityLayer={false} margin={{ left: 0, right: 12, top: 4 }} barCategoryGap={6}>
            <CartesianGrid horizontal={false} />
            <YAxis dataKey="label" type="category" width={NAME_WIDTH} tickLine={false} axisLine={false} interval={0} tick={<NameTick />} />
            <XAxis type="number" tickLine={false} axisLine={false} domain={[0, "auto"]} allowDecimals={false} tickMargin={4} tickFormatter={axis} />
            {tooltip}
            {bars}
          </BarChart>
        </ChartContainer>
      ) : (
        <ChartContainer config={config} aria-hidden="true" className="h-64 w-full" style={{ aspectRatio: "auto" }}>
          <BarChart data={data} accessibilityLayer={false} margin={{ left: 0, right: 8 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} interval={0} tick={{ fontSize: 11 }} />
            <YAxis width={money ? 48 : 32} tickLine={false} axisLine={false} domain={[0, "auto"]} allowDecimals={false} tickFormatter={axis} />
            {tooltip}
            {bars}
          </BarChart>
        </ChartContainer>
      )}
    </div>
  );
}
