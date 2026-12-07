"use client";

import { Field } from "@base-ui/react/field";
import { Form } from "@base-ui/react/form";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { AlertTriangleIcon, ArrowRightIcon, PackageIcon } from "lucide-react";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { Fresh } from "@/components/shared/fresh";
import { NotFoundScreen } from "@/components/shared/not-found-screen";
import { PendingButton } from "@/components/shared/pending-button";
import { RequiredMark, TextField } from "@/components/shared/text-field";
import { notify } from "@/components/shared/toaster";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatQuantity, formatWhole } from "@/lib/format";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { orderBranches } from "@/lib/branch-helpers";
import { useFocusOnArrival } from "@/lib/use-focus";
import { usePending } from "@/lib/use-pending";
import { NO_FIGURE, formatMoney, usdToKhr } from "@/lib/money";
import { cn } from "@/lib/utils";
import { answers, fieldErrors, fill, itemForm, labels, notFound, toasts } from "./content";
import { createItemAction, updateItemAction } from "./actions";
import type { ItemFields } from "./item-rows";
import { useItemRows } from "./item-rows-provider";
import { markAdjustOnArrival } from "./adjust-stock-dialog";
import { byText } from "./queries";
import {
  LIMITS,
  categoryChoiceError,
  formatPercent,
  isSkuTaken,
  itemNameError,
  marginOf,
  minimumStockError,
  openingStockError,
  parseMoney,
  parseQuantity,
  priceError,
  stockUsesDecimals,
  unitChoiceError,
} from "./rules";

type Errors = Partial<Record<"item_name" | "sku" | "item_category_id" | "unit_id" | "minimum_stock" | "allows_decimals" | "cost_price" | "selling_price", string>> & {
  opening: Record<string, string>;
};

type Values = {
  item_name: string;
  sku: string;
  item_category_id: string;
  unit_id: string;
  minimum_stock: string;
  allows_decimals: boolean;
  cost_price: string;
  selling_price: string;
  opening: Record<string, string>;
  /** Branches left unticked: no stock row is made for them */
  off: Record<string, boolean>;
};

const NO_ERRORS: Errors = { opening: {} };
const FORM_ID = "item-form";
const FIELD_ORDER = ["item_name", "sku", "item_category_id", "unit_id", "minimum_stock", "allows_decimals", "cost_price", "selling_price"] as const;

export function AddItem() {
  return (
    <Fresh>
      <ItemScreen mode="add" />
    </Fresh>
  );
}

export function EditItem({ item_id }: { item_id: string }) {
  return (
    <Fresh>
      <ItemScreen mode="edit" item_id={item_id} />
    </Fresh>
  );
}

function ItemScreen({ mode, item_id }: { mode: "add" | "edit"; item_id?: string }) {
  const { rows } = useItemRows();
  const item = mode === "edit" ? rows.items.find((row) => row.item_id === item_id) : undefined;
  if (mode === "edit" && !item) return <NotFoundScreen title={notFound.title} href="/items" linkLabel={notFound.backToItems} />;
  return <ItemFormScreen mode={mode} item_id={item?.item_id} />;
}

function ItemFormScreen({ mode, item_id }: { mode: "add" | "edit"; item_id?: string }) {
  const root = useFocusOnArrival();
  const router = useRouter();
  const { rows, reload } = useItemRows();
  const { rows: people } = useBusinessRows();
  const { pending, run } = usePending(0);
  const item = rows.items.find((row) => row.item_id === item_id);

  const categories = useMemo(
    () => rows.item_categories.filter((c) => c.is_active).sort((a, b) => byText(a.item_category_name, b.item_category_name)),
    [rows.item_categories],
  );
  const units = useMemo(() => rows.units.filter((u) => u.is_active).sort((a, b) => byText(a.unit_name, b.unit_name)), [rows.units]);
  const branches = orderBranches(people.branches.filter((branch) => branch.is_active));

  const [values, setValues] = useState<Values>(() => ({
    item_name: item?.item_name ?? "",
    sku: item?.sku ?? "",
    item_category_id: item && categories.some((c) => c.item_category_id === item.item_category_id) ? item.item_category_id : "",
    unit_id: item && units.some((u) => u.unit_id === item.unit_id) ? item.unit_id : "",
    minimum_stock: item?.minimum_stock != null ? String(item.minimum_stock) : "",
    allows_decimals: item?.allows_decimals ?? false,
    cost_price: item ? item.cost_price.toFixed(2) : "0",
    selling_price: item ? item.selling_price.toFixed(2) : "0",
    opening: {},
    off: {},
  }));
  // "Add and start another" stays on this page with an empty form instead of opening the new item
  const another = useRef(false);
  const [errors, setErrors] = useState<Errors>(NO_ERRORS);

  const sellingPrice = parseMoney(values.selling_price);
  const costPrice = parseMoney(values.cost_price);
  const margin = sellingPrice !== null && costPrice !== null ? marginOf(sellingPrice, costPrice) : null;
  const belowCost = sellingPrice !== null && costPrice !== null && sellingPrice < costPrice;
  const rate = people.business.exchange_rate;
  // "≈ ៛45,900 at 4,100 KHR per USD" under a price, when the business has a rate
  const inRiel = (usd: number | null) =>
    usd && usd > 0 && rate > 0 ? fill(itemForm.inRiel, { riel: formatMoney(usdToKhr(usd, rate), "KHR"), rate: formatWhole(rate) }) : undefined;
  const stocks = item ? rows.item_stocks.filter((stock) => stock.item_id === item.item_id) : [];
  const unitName = units.find((u) => u.unit_id === values.unit_id)?.unit_name;

  const set = <K extends keyof Values>(field: K, value: Values[K]) => {
    setValues((current) => ({ ...current, [field]: value }));
    if (field in errors) setErrors((current) => ({ ...current, [field]: undefined }));
  };
  const input = (field: "item_name" | "sku" | "minimum_stock" | "cost_price" | "selling_price") => ({
    value: values[field],
    disabled: pending,
    error: errors[field],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => set(field, event.target.value),
  });

  function focusFirst(form: HTMLFormElement, next: Errors) {
    const key = FIELD_ORDER.find((name) => next[name]);
    if (key) {
      form.querySelector<HTMLElement>(`[name="${key}"], [data-field="${key}"]`)?.focus();
      return;
    }
    const branch = Object.keys(next.opening).find((id) => next.opening[id]);
    if (branch) form.querySelector<HTMLElement>(`[name="opening_${branch}"]`)?.focus();
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const next: Errors = {
      item_name: itemNameError(values.item_name),
      item_category_id: categoryChoiceError(values.item_category_id),
      unit_id: unitChoiceError(values.unit_id),
      minimum_stock: minimumStockError(values.minimum_stock),
      cost_price: priceError(values.cost_price, fieldErrors.costPriceRequired),
      selling_price: priceError(values.selling_price, fieldErrors.sellingPriceRequired),
      opening: {},
    };
    if (item && item.allows_decimals && !values.allows_decimals && stockUsesDecimals(rows.item_stocks, rows.stock_movements, item.item_id)) {
      next.allows_decimals = fieldErrors.decimalsInUse;
    }
    if (mode === "add") {
      for (const branch of branches.filter((b) => !values.off[b.branch_id])) {
        const error = openingStockError(values.opening[branch.branch_id] ?? "", values.allows_decimals);
        if (error) next.opening[branch.branch_id] = error;
      }
    }
    setErrors(next);
    if (FIELD_ORDER.some((name) => next[name]) || Object.keys(next.opening).length > 0) {
      focusFirst(form, next);
      return;
    }
    run(() => {
      if (isSkuTaken(rows.items, values.sku, item?.item_id)) {
        const taken = { ...NO_ERRORS, sku: answers.skuTaken };
        setErrors(taken);
        focusFirst(form, taken);
        return;
      }
      const fields: ItemFields = {
        item_name: values.item_name.trim(),
        sku: values.sku.trim(),
        item_category_id: values.item_category_id,
        unit_id: values.unit_id,
        selling_price: parseMoney(values.selling_price) ?? 0,
        cost_price: parseMoney(values.cost_price) ?? 0,
        minimum_stock: values.minimum_stock.trim() === "" ? null : parseQuantity(values.minimum_stock),
        allows_decimals: values.allows_decimals,
      };
      // Returned, so the double-submit guard holds until the save is done
      return (async () => {
      try {
        const response = mode === "edit" && item
          ? await updateItemAction(item.item_id, {
          item_name: fields.item_name,
          sku: fields.sku || null,
          item_category_id: fields.item_category_id,
          unit_id: fields.unit_id,
          minimum_stock: fields.minimum_stock,
          allows_decimals: fields.allows_decimals,
          cost_price: fields.cost_price,
          selling_price: fields.selling_price,
          })
          : await createItemAction({
              item_name: fields.item_name,
              sku: fields.sku || null,
              item_category_id: fields.item_category_id,
              unit_id: fields.unit_id,
              minimum_stock: fields.minimum_stock,
              allows_decimals: fields.allows_decimals,
              cost_price: fields.cost_price,
              selling_price: fields.selling_price,
              opening_stocks: branches.filter((branch) => !values.off[branch.branch_id]).map((branch) => ({ branch_id: branch.branch_id, quantity: parseQuantity(values.opening[branch.branch_id] ?? "") ?? 0 })),
            });
        if (!response.ok) {
          notify({ title: mode === "edit" ? "The item couldn't be updated" : "The item couldn't be created", text: response.message, tone: "error" });
          return;
        }
        await reload();
        if (mode === "edit" && item) {
          notify({ title: toasts.itemUpdated.title });
          router.push(`/items/${item.item_id}`);
        } else {
          const id = response.data.item_id;
          notify({ title: toasts.itemAdded.title, text: fill(toasts.itemAdded.text, { item_name: values.item_name.trim() }) });
          if (another.current) {
            // The category, unit and branches are often the same for the next one: kept; the rest starts empty
            setValues((current) => ({ ...current, item_name: "", sku: "", minimum_stock: "", cost_price: "0", selling_price: "0", opening: {} }));
            setErrors(NO_ERRORS);
            form.querySelector<HTMLElement>('[name="item_name"]')?.focus();
          } else router.push(`/items/${id}`);
        }
      } catch {
        notify({ title: mode === "edit" ? "The item couldn't be updated" : "The item couldn't be created", text: "The inventory service request failed.", tone: "error" });
      }
      })();
    });
  }

  const title = mode === "add" ? itemForm.addTitle : itemForm.editTitle;
  const missing = !values.item_name.trim() || !values.item_category_id || !values.unit_id;
  const cancelHref = item ? `/items/${item.item_id}` : "/items";

  return (
    <div ref={root} className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Breadcrumb aria-label={labels.breadcrumb}>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href="/items" className="inline-flex h-10 items-center" />}>{labels.backToItems}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            {item ? (
              <>
                <BreadcrumbItem>
                  <BreadcrumbLink render={<Link href={`/items/${item.item_id}`} className="inline-flex h-10 max-w-48 items-center truncate" title={item.item_name} />}>
                    {item.item_name}
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
              </>
            ) : null}
            <BreadcrumbItem>
              <BreadcrumbPage>{title}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <div>
          <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
            {title}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{mode === "add" ? itemForm.addSubtitle : itemForm.editSubtitle}</p>
        </div>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <Form id={FORM_ID} onSubmit={submit} className="app-rise flex min-w-0 flex-col gap-6">
        <section className="flex flex-col gap-5 rounded-xl border bg-card p-5">
          <h2 className="text-base font-semibold">{itemForm.detailsCard}</h2>
          <div className="grid gap-5 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <TextField name="item_name" compact label={itemForm.itemName} maxLength={LIMITS.itemName} aria-required="true" autoComplete="off" {...input("item_name")} />
            <TextField name="sku" compact label={itemForm.sku} hint={itemForm.skuHint} maxLength={LIMITS.sku} autoComplete="off" {...input("sku")} />
          </div>
          <div className="grid gap-5 md:grid-cols-3">
            <Choice
              field="item_category_id"
              label={itemForm.category}
              placeholder={itemForm.placeholderCategory}
              value={values.item_category_id}
              options={categories.map((c) => ({ value: c.item_category_id, label: c.item_category_name }))}
              error={errors.item_category_id}
              disabled={pending}
              onChange={(value) => set("item_category_id", value)}
            />
            <Choice
              field="unit_id"
              label={itemForm.unit}
              placeholder={itemForm.placeholderUnit}
              value={values.unit_id}
              options={units.map((u) => ({ value: u.unit_id, label: u.unit_name }))}
              error={errors.unit_id}
              disabled={pending}
              onChange={(value) => set("unit_id", value)}
            />
            <TextField name="minimum_stock" compact label={itemForm.minimumStock} hint={itemForm.minimumStockHint} inputMode="decimal" autoComplete="off" {...input("minimum_stock")} />
          </div>
          <Field.Root name="allows_decimals" disabled={pending} className="flex flex-col gap-1.5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex min-w-0 flex-col gap-0.5">
                <Field.Label className="text-sm font-medium" nativeLabel={false} render={<span id="allows-decimals-label" />}>
                  {itemForm.allowsDecimals}
                </Field.Label>
                <Field.Description className="text-sm text-muted-foreground">{itemForm.allowsDecimalsHint}</Field.Description>
              </div>
              <Switch
                name="allows_decimals"
                data-field="allows_decimals"
                aria-labelledby="allows-decimals-label"
                checked={values.allows_decimals}
                disabled={pending}
                onCheckedChange={(checked) => set("allows_decimals", checked)}
              />
            </div>
            {errors.allows_decimals ? <p className="text-sm text-destructive">{errors.allows_decimals}</p> : null}
          </Field.Root>
        </section>

        <section className="flex flex-col gap-5 rounded-xl border bg-card p-5">
          <div>
            <h2 className="text-base font-semibold">{itemForm.pricingCard}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{itemForm.pricingHint}</p>
          </div>
          <div className="grid gap-5 md:grid-cols-3">
            <TextField name="cost_price" compact label={itemForm.costPrice} hint={inRiel(costPrice)} aria-required="true" inputMode="decimal" autoComplete="off" {...input("cost_price")} />
            <TextField name="selling_price" compact label={itemForm.sellingPrice} hint={inRiel(sellingPrice)} aria-required="true" inputMode="decimal" autoComplete="off" {...input("selling_price")} />
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">{itemForm.margin}</span>
              <output data-slot="margin" className="flex h-10 items-center rounded-lg border bg-muted/40 px-3 font-numeric text-sm tabular-nums">
                {margin === null
                  ? NO_FIGURE
                  : fill(unitName ? itemForm.marginPer : itemForm.marginValue, { percent: margin.percent === null ? NO_FIGURE : formatPercent(margin.percent), amount: formatMoney(margin.amount), unit: unitName?.toLowerCase() ?? "" })}
              </output>
            </div>
          </div>
          {belowCost ? (
            <p role="status" data-slot="below-cost" className="flex items-center gap-2 text-sm text-foreground">
              <AlertTriangleIcon aria-hidden="true" className="size-4 shrink-0 text-chart-3" />
              {fieldErrors.sellingBelowCost}
            </p>
          ) : null}
        </section>

        {mode === "add" ? (
          <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
            <div>
              <h2 className="text-base font-semibold">{itemForm.stockCard}</h2>
              <p className="mt-0.5 text-sm text-muted-foreground">{itemForm.stockHint}</p>
            </div>
            <div className="flex flex-col divide-y overflow-hidden rounded-lg border">
              <div className="grid grid-cols-[minmax(0,1fr)_8rem] items-center gap-4 bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground sm:grid-cols-[minmax(0,1fr)_8rem_9rem]">
                <span>{itemForm.branch}</span>
                <span className="text-right">{itemForm.openingStock}</span>
                <span className="hidden sm:block">{itemForm.stockStatus}</span>
              </div>
              {branches.map((branch) => {
                const id = `opening-${branch.branch_id}`;
                const error = errors.opening[branch.branch_id];
                const on = !values.off[branch.branch_id];
                return (
                  <div key={branch.branch_id} className="flex flex-col gap-1 px-4 py-2" data-opening={branch.branch_id}>
                    <div className="grid grid-cols-[minmax(0,1fr)_8rem] items-center gap-4 sm:grid-cols-[minmax(0,1fr)_8rem_9rem]">
                      <span className="flex min-w-0 items-center gap-3">
                        <Checkbox
                          aria-label={fill(itemForm.stockedAt, { branch_name: branch.branch_name })}
                          checked={on}
                          disabled={pending}
                          onCheckedChange={(checked) => {
                            setValues((current) => ({ ...current, off: { ...current.off, [branch.branch_id]: !checked } }));
                            setErrors((current) => ({ ...current, opening: { ...current.opening, [branch.branch_id]: "" } }));
                          }}
                        />
                        <label htmlFor={id} className={cn("min-w-0 truncate text-sm", !on && "text-muted-foreground")} title={branch.branch_name}>
                          {branch.branch_name}
                        </label>
                      </span>
                      <Input
                        id={id}
                        name={`opening_${branch.branch_id}`}
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder="0"
                        aria-invalid={error ? true : undefined}
                        disabled={pending || !on}
                        value={on ? (values.opening[branch.branch_id] ?? "") : ""}
                        onChange={(event) => {
                          setValues((current) => ({ ...current, opening: { ...current.opening, [branch.branch_id]: event.target.value } }));
                          setErrors((current) => ({ ...current, opening: { ...current.opening, [branch.branch_id]: "" } }));
                        }}
                        className="h-10 w-32 text-right font-numeric text-sm tabular-nums md:text-sm"
                      />
                      <span className="hidden sm:block">
                        <StockStatus on={on} text={values.opening[branch.branch_id] ?? ""} minimum={values.minimum_stock} />
                      </span>
                    </div>
                    {error ? <p className="text-right text-sm text-destructive">{error}</p> : null}
                  </div>
                );
              })}
            </div>
          </section>
        ) : (
          <EditStock stocks={stocks} branches={branches} minimum={values.minimum_stock} unit={unitName} />
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href={cancelHref} className={cn(buttonVariants({ variant: "outline" }), "h-10 px-4")} aria-disabled={pending || undefined} tabIndex={pending ? -1 : undefined}>
            {itemForm.cancel}
          </Link>
          {mode === "add" ? <p className="min-w-48 flex-1 text-right text-sm text-muted-foreground">{missing ? itemForm.fillToAdd : itemForm.allRequired}</p> : null}
          <div className="flex flex-wrap items-center justify-end gap-3">
            {mode === "add" ? (
              <Button type="submit" variant="outline" className="h-10 px-4" disabled={pending} onClick={() => (another.current = true)}>
                {itemForm.addAnother}
              </Button>
            ) : null}
            <PendingButton compact pending={pending} onClick={() => (another.current = false)}>
              {mode === "add" ? itemForm.saveAdd : itemForm.saveEdit}
            </PendingButton>
          </div>
        </div>
      </Form>

      <aside className="flex flex-col gap-6 xl:sticky xl:top-20">
        <ItemPreview
          name={values.item_name}
          sku={values.sku}
          category={categories.find((c) => c.item_category_id === values.item_category_id)?.item_category_name}
          unit={units.find((u) => u.unit_id === values.unit_id)?.unit_name}
          selling={sellingPrice}
          cost={costPrice}
          stockedAt={mode === "add" ? branches.filter((b) => !values.off[b.branch_id]).length : stocks.length}
          opening={mode === "add" ? branches.filter((b) => !values.off[b.branch_id]).reduce((sum, b) => sum + (parseQuantity(values.opening[b.branch_id] ?? "") ?? 0), 0) : stocks.reduce((sum, stock) => sum + stock.quantity, 0)}
          openingLabel={mode === "add" ? itemForm.openingStock : itemForm.totalStock}
        />
        {mode === "add" ? (
          <section className="flex flex-col gap-2 rounded-xl border bg-card p-5">
            <h2 className="text-base font-semibold">{itemForm.manyTitle}</h2>
            <p className="text-sm text-muted-foreground">{itemForm.manyText}</p>
            <Link href="/items/import" className="inline-flex h-10 items-center gap-1.5 self-start text-sm font-medium text-primary hover:underline">
              {itemForm.manyLink}
              <ArrowRightIcon aria-hidden="true" className="size-4" />
            </Link>
          </section>
        ) : item ? (
          <section className="flex flex-col gap-2 rounded-xl border bg-card p-5">
            <h2 className="text-base font-semibold">{itemForm.changeStockTitle}</h2>
            <p className="text-sm text-muted-foreground">{itemForm.changeStockText}</p>
            <Link href={`/items/${item.item_id}`} onClick={() => markAdjustOnArrival(item.item_id)} className="inline-flex h-10 items-center gap-1.5 self-start text-sm font-medium text-primary hover:underline">
              {itemForm.changeStockLink}
              <ArrowRightIcon aria-hidden="true" className="size-4" />
            </Link>
          </section>
        ) : null}
      </aside>
      </div>
    </div>
  );
}

/** A required choice: a labelled select with its error under it; the trigger takes focus when it is the first to fix */
function Choice({
  field,
  label,
  placeholder,
  value,
  options,
  error,
  disabled,
  onChange,
}: {
  field: string;
  label: string;
  placeholder: string;
  value: string;
  options: { value: string; label: string }[];
  error?: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const items = useMemo(() => options, [options]);
  return (
    <Field.Root name={field} disabled={disabled} className="flex flex-col items-stretch gap-1.5">
      <div className="flex items-baseline gap-2">
        <Field.Label className="text-sm font-medium">{label}</Field.Label>
        <RequiredMark />
      </div>
      <Select value={value === "" ? null : value} items={items} onValueChange={(next) => onChange(String(next ?? ""))}>
        <SelectTrigger data-size="field" data-field={field} className="h-10 w-full" aria-invalid={error ? true : undefined} aria-required="true">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value} className="h-10">
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </Field.Root>
  );
}

/** What the opening stock means at a branch, against the minimum when one is set */
function StockStatus({ on, text, minimum }: { on: boolean; text: string; minimum: string }) {
  if (!on) return <span className="text-sm text-muted-foreground">{itemForm.notStocked}</span>;
  const quantity = parseQuantity(text);
  const min = minimum.trim() === "" ? null : parseQuantity(minimum);
  if (quantity === null || quantity === 0) return <span className="text-sm text-muted-foreground">{NO_FIGURE}</span>;
  if (min !== null && quantity <= min) return <StatusBadge tone="warning" className="whitespace-nowrap">{itemForm.belowMinimum}</StatusBadge>;
  return <StatusBadge tone="success">{itemForm.inStock}</StatusBadge>;
}

/** The right-hand card: the item as it will look, filled in as the form is typed */
function ItemPreview(props: {
  name: string;
  sku: string;
  category: string | undefined;
  unit: string | undefined;
  selling: number | null;
  cost: number | null;
  stockedAt: number | null;
  opening: number | null;
  openingLabel: string;
}) {
  const sub = [props.sku.trim() || itemForm.previewSku, props.category ?? itemForm.previewCategory].join(" · ");
  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
      <h2 className="text-base font-semibold">{itemForm.preview}</h2>
      <div className="flex items-center gap-3 border-b pb-4">
        <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <PackageIcon className="size-5" />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className={cn("truncate text-sm font-medium", !props.name.trim() && "text-muted-foreground")}>{props.name.trim() || itemForm.previewName}</span>
          <span className="truncate text-xs text-muted-foreground">{sub}</span>
        </span>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        <dt className="text-muted-foreground">{itemForm.sellingPrice}</dt>
        <dd className="text-right font-numeric tabular-nums">{props.selling ? formatMoney(props.selling) : NO_FIGURE}</dd>
        <dt className="text-muted-foreground">{itemForm.costPrice}</dt>
        <dd className="text-right font-numeric tabular-nums">{props.cost ? formatMoney(props.cost) : NO_FIGURE}</dd>
        {props.stockedAt !== null ? (
          <>
            <dt className="text-muted-foreground">{itemForm.previewStocked}</dt>
            <dd className="text-right">{props.stockedAt === 1 ? itemForm.oneBranch : fill(itemForm.branches, { n: props.stockedAt })}</dd>
          </>
        ) : null}
        {props.opening !== null ? (
          <>
            <dt className="text-muted-foreground">{props.openingLabel}</dt>
            <dd className="text-right font-numeric tabular-nums">
              {formatQuantity(props.opening)} {props.unit ? <span className="font-sans text-xs text-muted-foreground">{props.unit}</span> : null}
            </dd>
          </>
        ) : null}
      </dl>
    </section>
  );
}

/** Edit mode: the stock at each branch, read only (stock changes go through an adjustment, so the history stays complete) */
function EditStock({ stocks, branches, minimum, unit }: { stocks: { branch_id: string; quantity: number }[]; branches: { branch_id: string; branch_name: string }[]; minimum: string; unit: string | undefined }) {
  const min = minimum.trim() === "" ? null : parseQuantity(minimum);
  const shown = branches.filter((branch) => stocks.some((stock) => stock.branch_id === branch.branch_id));
  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
      <div>
        <h2 className="text-base font-semibold">{itemForm.stockCard}</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">{itemForm.editStockHint}</p>
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">{itemForm.noStockRows}</p>
      ) : (
        <div className="flex flex-col divide-y overflow-hidden rounded-lg border">
          <div className="grid grid-cols-[minmax(0,1fr)_8rem_9rem] items-center gap-4 bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground">
            <span>{itemForm.branch}</span>
            <span className="text-right">{itemForm.currentStock}</span>
            <span>{itemForm.stockStatus}</span>
          </div>
          {shown.map((branch) => {
            const quantity = stocks.find((stock) => stock.branch_id === branch.branch_id)?.quantity ?? 0;
            const low = quantity < 0 || (min !== null && quantity <= min);
            return (
              <div key={branch.branch_id} className="grid min-h-12 grid-cols-[minmax(0,1fr)_8rem_9rem] items-center gap-4 px-4 py-2">
                <span className="min-w-0 truncate text-sm" title={branch.branch_name}>{branch.branch_name}</span>
                <span className="text-right font-numeric text-sm tabular-nums">
                  {formatQuantity(quantity)} {unit ? <span className="font-sans text-xs text-muted-foreground">{unit}</span> : null}
                </span>
                <span>
                  <StatusBadge tone={low ? "warning" : "success"} className="whitespace-nowrap">{low ? itemForm.lowStock : itemForm.inStock}</StatusBadge>
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
