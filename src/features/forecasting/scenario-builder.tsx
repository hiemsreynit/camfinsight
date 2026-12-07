"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Building2Icon, ChevronRightIcon, Loader2Icon, PackageIcon, RotateCcwIcon, SparklesIcon, TrendingDownIcon } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { WarningNotice } from "@/components/shared/warning-notice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useCurrentUser } from "@/components/layout/use-current-user";
import type { WhatIfScenarios } from "@/lib/api/forecasting";
import { useSelection } from "@/lib/branch-selection";
import { formatWhole } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { canAccess } from "@/lib/permissions";
import { useFocusOnArrival } from "@/lib/use-focus";
import { cn } from "@/lib/utils";
import { loadWhatIfContextAction, runWhatIfAction, type WhatIfContext, type WhatIfResult } from "./actions";
import { builder, fill, header, loadError, plans } from "./content";
import { addDays } from "./forecast-math";
import { ManagerNotice } from "./other-states";
import { summariseWarnings } from "./warning-summary";
import { SaveBudgetButton } from "./save-budget";
import { dayText } from "./overview-tab";
import { DROP_MAX_PCT, DURATIONS, PERIODS, RAMPS, SUPPLIER_MAX_PCT, buildScenarios, initialForm, isPreset, type FormErrors, type Preset, type ScenarioForm } from "./scenario-model";

const ScenarioChart = dynamic(() => import("./scenario-chart"), { ssr: false, loading: () => <Skeleton className="h-72 w-full rounded-lg" /> });

const RUN_DELAY_MS = 600;
const NAMES: Record<Preset, string> = { "new-branch": plans[0].title, supplier: plans[1].title, "sales-drop": plans[2].title };

type Run = { status: "idle" } | { status: "running"; last: WhatIfResult | null } | { status: "ready"; result: WhatIfResult; request: string } | { status: "error"; message: string; last: WhatIfResult | null };

/** The builder for the business owner; a branch manager is told forecasting is the owner's */
export function ScenarioScreen() {
  const user = useCurrentUser();
  if (user !== null && !canAccess(user, "forecasting")) return <ManagerNotice branch={null} />;
  return <ScenarioBuilder />;
}

function ScenarioBuilder() {
  const root = useFocusOnArrival();
  const params = useSearchParams();
  const preset = isPreset(params.get("preset")) ? (params.get("preset") as Preset) : null;
  const selection = useSelection();
  const [context, setContext] = useState<{ status: "loading" } | { status: "ready"; context: WhatIfContext } | { status: "error"; message: string }>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void loadWhatIfContextAction().then((res) => {
      if (active) setContext(res.ok ? { status: "ready", context: res.context } : { status: "error", message: res.message });
    });
    return () => {
      active = false;
    };
  }, [attempt]);

  return (
    <div ref={root} className="flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm text-muted-foreground">
        <Link href="/forecasting" className="rounded hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
          {builder.breadcrumbForecasting}
        </Link>
        <ChevronRightIcon aria-hidden="true" className="size-4" />
        <span aria-current="page" className="font-medium text-foreground">
          {builder.breadcrumb}
        </span>
      </nav>
      {context.status === "loading" ? (
        <div aria-busy="true" className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <Skeleton className="h-[36rem] rounded-xl" />
          <Skeleton className="h-[36rem] rounded-xl" />
        </div>
      ) : context.status === "error" ? (
        <section className="rounded-xl border bg-card">
          <EmptyState title={context.message || loadError.whatIf}>
            <Button
              type="button"
              variant="outline"
              className="h-10 px-4"
              onClick={() => {
                setContext({ status: "loading" });
                setAttempt((n) => n + 1);
              }}
            >
              {loadError.tryAgain}
            </Button>
          </EmptyState>
        </section>
      ) : (
        <Builder
          context={context.context}
          preset={preset}
          defaultBranch={selection.branch_id && context.context.branches.some((b) => b.branch_id === selection.branch_id) ? selection.branch_id : "all"}
        />
      )}
    </div>
  );
}

function Builder({ context, preset, defaultBranch }: { context: WhatIfContext; preset: Preset | null; defaultBranch: string }) {
  const defaults = { today: context.today, goods_category_id: context.goods_category_id, branch_monthly_revenue: context.branch_monthly_revenue, branch: defaultBranch, name: preset ? NAMES[preset] : builder.defaultName };
  const [form, setForm] = useState<ScenarioForm>(() => initialForm(preset, defaults));
  const [run, setRun] = useState<Run>({ status: "idle" });
  const ticket = useRef(0);
  const { errors, scenarios } = buildScenarios(form, context.today);
  const request = scenarios ? JSON.stringify({ name: form.name, horizon: form.horizon, branch: form.branch, category: form.supplier.category || context.goods_category_id, scenarios }) : null;

  useEffect(() => {
    if (request === null) return;
    const mine = ++ticket.current;
    const timer = setTimeout(() => {
      setRun((r) => ({ status: "running", last: r.status === "ready" ? r.result : r.status === "running" || r.status === "error" ? r.last : null }));
      const input = JSON.parse(request) as { name: string; horizon: number; branch: string; category: string | null; scenarios: WhatIfScenarios };
      void runWhatIfAction({ name: input.name, horizon: input.horizon, branch_id: input.branch === "all" ? null : input.branch, goods_category_id: input.category, scenarios: input.scenarios }).then((res) => {
        if (mine !== ticket.current) return;
        setRun((r) => (res.ok ? { status: "ready", result: res.result, request } : { status: "error", message: res.message, last: r.status === "running" ? r.last : null }));
      });
    }, RUN_DELAY_MS);
    return () => clearTimeout(timer);
  }, [request]);

  const set = <K extends keyof ScenarioForm>(key: K, value: ScenarioForm[K]) => setForm((f) => ({ ...f, [key]: value }));
  const result = run.status === "ready" ? run.result : run.status === "running" || run.status === "error" ? run.last : null;
  const shown = request === null ? null : result;
  const anyOn = form.newBranch.on || form.supplier.on || form.drop.on;
  const hasErrors = Object.keys(errors).length > 0;
  // Only a finished run of exactly these inputs may become a target budget (not the last result while the next one waits)
  const current = run.status === "ready" && run.request === request;

  return (
    <>
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
              {builder.title}
            </h1>
            <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-muted px-2.5 text-xs font-medium">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-muted-foreground" />
              {builder.draft}
            </span>
            <span className="inline-flex h-6 items-center gap-1 rounded-full bg-accent px-2.5 text-xs font-semibold text-accent-foreground">
              <SparklesIcon aria-hidden="true" className="size-3" />
              {header.predicted}
            </span>
          </div>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{builder.subtitle}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button type="button" variant="ghost" className="h-10 gap-2 px-4 text-primary hover:text-primary" onClick={() => setForm(initialForm(preset, defaults))}>
            <RotateCcwIcon aria-hidden="true" className="size-4" />
            {builder.reset}
          </Button>
          {shown && scenarios && anyOn ? (
            <SaveBudgetButton name={form.name || builder.defaultName} branch={form.branch} horizon={form.horizon} scenarios={scenarios as WhatIfScenarios} result={shown} disabled={!current || hasErrors} />
          ) : null}
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="flex flex-col gap-4">
          <p className="text-xs font-semibold text-muted-foreground">{builder.assumptions}</p>
          <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
            <h2 className="text-base font-semibold">{builder.scenario}</h2>
            <Field label={builder.name}>
              <Input value={form.name} maxLength={100} onChange={(e) => set("name", e.target.value)} className="h-10" />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={builder.branch}>
                <Picker
                  label={builder.branch}
                  value={form.branch}
                  items={[{ value: "all", label: builder.allBranches }, ...context.branches.map((b) => ({ value: b.branch_id, label: b.name }))]}
                  onChange={(v) => set("branch", v)}
                />
              </Field>
              <Field label={builder.period}>
                <Picker
                  label={builder.period}
                  value={String(form.horizon)}
                  items={PERIODS.map((n) => ({ value: String(n), label: fill(builder.days, { n }) }))}
                  onChange={(v) => set("horizon", Number(v) as ScenarioForm["horizon"])}
                />
              </Field>
            </div>
          </section>

          <ToggleCard
            icon={<Building2Icon />}
            title={builder.newBranch}
            text={builder.newBranchText}
            on={form.newBranch.on}
            note={form.newBranch.on && form.newBranch.setup ? fill(builder.setupNote, { amount: formatMoney(Number(form.newBranch.setup.replace(/,/g, "")) || 0) }) : null}
            onToggle={(on) => set("newBranch", { ...form.newBranch, on })}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <MoneyField label={builder.setupCost} value={form.newBranch.setup} error={errors.setup} onChange={(v) => set("newBranch", { ...form.newBranch, setup: v })} />
              <DateField label={builder.opening} value={form.newBranch.opening} error={errors.opening} today={context.today} horizon={form.horizon} onChange={(v) => set("newBranch", { ...form.newBranch, opening: v })} />
              <MoneyField label={builder.rent} value={form.newBranch.rent} error={errors.rent} onChange={(v) => set("newBranch", { ...form.newBranch, rent: v })} />
              <MoneyField label={builder.otherCosts} value={form.newBranch.other} error={errors.other} onChange={(v) => set("newBranch", { ...form.newBranch, other: v })} />
              <MoneyField label={builder.monthlySales} value={form.newBranch.sales} error={errors.sales} onChange={(v) => set("newBranch", { ...form.newBranch, sales: v })} />
              <Field label={builder.rampUp}>
                <Picker
                  label={builder.rampUp}
                  value={form.newBranch.ramp}
                  items={RAMPS.map((r) => ({ value: r, label: builder.ramp[Number(r) as keyof typeof builder.ramp] }))}
                  onChange={(v) => set("newBranch", { ...form.newBranch, ramp: v as ScenarioForm["newBranch"]["ramp"] })}
                />
              </Field>
            </div>
          </ToggleCard>

          <ToggleCard icon={<PackageIcon />} title={builder.supplier} text={builder.supplierText} on={form.supplier.on} onToggle={(on) => set("supplier", { ...form.supplier, on })}>
            <div className="grid gap-4 sm:grid-cols-2">
              <PctField label={builder.increase} value={form.supplier.pct} error={errors.supplierPct} max={SUPPLIER_MAX_PCT} onChange={(v) => set("supplier", { ...form.supplier, pct: v })} />
              <DateField label={builder.starts} value={form.supplier.starts} error={errors.supplierStarts} today={context.today} horizon={form.horizon} onChange={(v) => set("supplier", { ...form.supplier, starts: v })} />
              <Field label={builder.goodsCategory} className="sm:col-span-2" error={errors.category ? builder.errors.category : undefined}>
                <Picker
                  label={builder.goodsCategory}
                  value={form.supplier.category}
                  placeholder={builder.noGoodsCategory}
                  items={context.categories.map((c) => ({ value: c.id, label: c.name }))}
                  onChange={(v) => set("supplier", { ...form.supplier, category: v })}
                />
              </Field>
            </div>
          </ToggleCard>

          <ToggleCard icon={<TrendingDownIcon />} title={builder.salesDrop} text={builder.salesDropText} on={form.drop.on} onToggle={(on) => set("drop", { ...form.drop, on })}>
            <div className="grid gap-4 sm:grid-cols-2">
              <DateField label={builder.starts} value={form.drop.starts} error={errors.dropStarts} today={context.today} horizon={form.horizon} onChange={(v) => set("drop", { ...form.drop, starts: v })} />
              <PctField label={builder.decrease} value={form.drop.pct} error={errors.dropPct} max={DROP_MAX_PCT} onChange={(v) => set("drop", { ...form.drop, pct: v })} />
              <Field label={builder.duration}>
                <Picker
                  label={builder.duration}
                  value={form.drop.duration}
                  items={DURATIONS.map((d) => ({ value: d, label: builder.durations[Number(d) as keyof typeof builder.durations] }))}
                  onChange={(v) => set("drop", { ...form.drop, duration: v as ScenarioForm["drop"]["duration"] })}
                />
              </Field>
            </div>
          </ToggleCard>
        </div>

        <Results form={form} run={run} result={shown} anyOn={anyOn} hasErrors={hasErrors} />
      </div>
    </>
  );
}

function Results({ form, run, result, anyOn, hasErrors }: { form: ScenarioForm; run: Run; result: WhatIfResult | null; anyOn: boolean; hasErrors: boolean }) {
  const lines = ["p10", "p50", "p90"] as const;
  const sim = result?.simulation;
  const lastDay = sim?.daily.at(-1)?.date;
  const signed = (n: number) => `${n >= 0 ? "+" : "−"}$${formatWhole(Math.abs(n))}`;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold text-muted-foreground">{builder.results}</p>
        <div className="flex items-center gap-3">
          <span role="status" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
            {run.status === "running" ? (
              <>
                <Loader2Icon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
                {builder.updating}
              </>
            ) : null}
          </span>
        </div>
      </div>
      {!anyOn ? (
        <section className="rounded-xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">{builder.turnOn}</section>
      ) : run.status === "error" && !result ? (
        <WarningNotice>
          <p className="text-sm">{run.message}</p>
        </WarningNotice>
      ) : !sim ? (
        hasErrors ? null : <Skeleton aria-busy="true" className="h-[30rem] w-full rounded-xl" />
      ) : (
        <div className={cn("flex flex-col gap-4 transition-opacity", run.status === "running" && "opacity-60")}>
          <section className="overflow-hidden rounded-xl border bg-card">
            <div className="p-5">
              <h2 className="text-base font-semibold">{builder.resultsTitle}</h2>
              <p className="text-sm text-muted-foreground">{builder.resultsText}</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[34rem] text-sm">
                <thead className="border-y bg-muted/50 text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-5 py-2.5 text-left font-medium">
                      {builder.result}
                    </th>
                    {[builder.conservative, builder.expected, builder.optimistic].map((h) => (
                      <th key={h} scope="col" className="px-5 py-2.5 text-right font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(
                    [
                      [builder.rowRevenue, "total_revenue", "revenue"],
                      [builder.rowExpenses, "total_expenses", "expenses"],
                      [fill(builder.rowClosing, { date: lastDay ? dayText(lastDay) : "" }), "closing_cash", "closing_cash"],
                    ] as const
                  ).map(([label, field, delta]) => (
                    <tr key={field} className="border-b last:border-b-0">
                      <th scope="row" className="px-5 py-3 text-left font-medium">
                        {label}
                      </th>
                      {lines.map((line) => (
                        <td key={line} className="px-5 py-3 text-right">
                          <span className="block font-numeric font-medium tabular-nums">{formatMoney(sim.scenario[line][field])}</span>
                          <span className="block font-numeric text-xs whitespace-nowrap text-muted-foreground tabular-nums">{fill(builder.vsCurrent, { amount: signed(sim.delta[line][delta]) })}</span>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          {sim.warnings.length > 0 ? (
            <WarningNotice>
              <ul className="flex flex-col gap-1 text-sm">
                {summariseWarnings(sim.warnings, { money: (n) => formatMoney(n), day: dayText }).map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </WarningNotice>
          ) : null}
          <section className="flex flex-col gap-3 rounded-xl border bg-card p-5">
            <div>
              <h2 className="text-base font-semibold">{builder.cashTitle}</h2>
              <p className="text-sm text-muted-foreground">
                {fill(builder.cashText, { from: sim.daily[0] ? dayText(sim.daily[0].date) : "", to: lastDay ? dayText(lastDay) : "" })}
              </p>
            </div>
            <div className="flex flex-wrap gap-4 text-sm text-muted-foreground" aria-hidden="true">
              <span className="inline-flex items-center gap-1.5">
                <span className="block h-0 w-4 border-t-2 border-dashed border-chart-1" />
                {builder.current}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="block h-0 w-4 border-t-2 border-dashed border-chart-2" />
                {form.name || builder.defaultName}
              </span>
            </div>
            <ScenarioChart daily={sim.daily} name={form.name || builder.defaultName} />
            <div className="sr-only">
            <table>
              <caption>{builder.cashTable}</caption>
              <tbody>
                {sim.daily.filter((_, i) => i % 7 === 0 || i === sim.daily.length - 1).map((d) => (
                  <tr key={d.date}>
                    <th scope="row">{dayText(d.date)}</th>
                    <td>{`${builder.current}: ${formatMoney(d.baseline_cash_p50)}`}</td>
                    <td>{`${form.name || builder.defaultName}: ${formatMoney(d.scenario_cash_p50)}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </section>
          {result ? (
            <p className="text-sm text-muted-foreground">
              {fill(builder.basis, {
                cash: formatMoney(result.basis.opening_cash),
                costs: formatMoney(result.basis.monthly_operating_expenses),
                cogs: Math.round(result.basis.cost_of_goods_pct),
              })}{" "}
              {builder.footnote}
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}

function ToggleCard({ icon, title, text, on, note, onToggle, children }: { icon: React.ReactNode; title: string; text: string; on: boolean; note?: string | null; onToggle: (on: boolean) => void; children: React.ReactNode }) {
  return (
    <section className={cn("flex flex-col gap-4 rounded-xl border bg-card p-5", on && "border-primary ring-1 ring-primary/30")}>
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground [&_svg]:size-4">
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold">{title}</h2>
          <p className="text-sm text-muted-foreground">{text}</p>
        </div>
        <label className="flex h-10 shrink-0 cursor-pointer items-center gap-2 text-sm">
          <span className={on ? "font-medium text-primary" : "text-muted-foreground"}>{on ? (note ?? builder.on) : builder.off}</span>
          <Switch checked={on} onCheckedChange={(next) => onToggle(Boolean(next))} aria-label={title} />
        </label>
      </div>
      {on ? children : null}
    </section>
  );
}

function Field({ label, error, className, children }: { label: string; error?: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1.5 text-sm font-medium", className)}>
      {label}
      {children}
      {error ? <span className="text-xs font-normal text-destructive">{error}</span> : null}
    </label>
  );
}

const errorText = (error: FormErrors[keyof FormErrors] | undefined, max = 100) =>
  error === "amount" ? builder.errors.amount : error === "pct" ? fill(builder.errors.pct, { max }) : error === "date" ? builder.errors.date : undefined;

function MoneyField({ label, value, error, onChange }: { label: string; value: string; error?: FormErrors[keyof FormErrors]; onChange: (v: string) => void }) {
  return (
    <Field label={label} error={errorText(error)}>
      <span className="flex h-10 items-center rounded-md border bg-background focus-within:ring-3 focus-within:ring-ring/50 aria-invalid:border-destructive" aria-invalid={Boolean(error)}>
        <span className="border-r px-3 text-sm text-muted-foreground">USD</span>
        <input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={Boolean(error)} className="h-full min-w-0 flex-1 bg-transparent px-3 text-right font-numeric tabular-nums outline-none" />
      </span>
    </Field>
  );
}

function PctField({ label, value, error, max, onChange }: { label: string; value: string; error?: FormErrors[keyof FormErrors]; max: number; onChange: (v: string) => void }) {
  return (
    <Field label={label} error={errorText(error, max)}>
      <Input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={Boolean(error)} className="h-10 font-numeric tabular-nums" />
    </Field>
  );
}

function DateField({ label, value, error, today, horizon, onChange }: { label: string; value: string; error?: FormErrors[keyof FormErrors]; today: string; horizon: number; onChange: (v: string) => void }) {
  return (
    <Field label={label} error={errorText(error)}>
      <Input type="date" value={value} min={today} max={addDays(today, horizon - 1)} onChange={(e) => onChange(e.target.value)} aria-invalid={Boolean(error)} className="h-10" />
    </Field>
  );
}

function Picker({ label, value, items, placeholder, onChange }: { label: string; value: string; items: { value: string; label: string }[]; placeholder?: string; onChange: (v: string) => void }) {
  return (
    <Select value={value || null} items={items} onValueChange={(next) => next && onChange(String(next))}>
      <SelectTrigger aria-label={label} data-size="field" className="h-10 w-full">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value} className="min-h-10">
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
