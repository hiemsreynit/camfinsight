"use client";

import { Field } from "@base-ui/react/field";
import { Form } from "@base-ui/react/form";
import { useMemo, useState } from "react";
import { AlertTriangleIcon, PackageIcon } from "lucide-react";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { RequiredMark, TextField } from "@/components/shared/text-field";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { orderBranches } from "@/lib/branch-helpers";
import { formatQuantity } from "@/lib/format";
import type { AdjustmentType } from "@/lib/types/inventory";
import { cn } from "@/lib/utils";
import { adjustDialog, fieldErrors, fill, labels, toasts } from "./content";
import { createAdjustmentAction } from "./actions";
import { useItemRows } from "./item-rows-provider";
import { byText } from "./queries";
import { checkAdjustment, hasMovementAt, parseQuantity, round3, stockQuantity, type AdjustmentErrors } from "./rules";
import { useViewer } from "./use-viewer";
import { OptionCombobox } from "../sales-management/option-combobox";

export type AdjustState = { item_id?: string; branch_id?: string; opener: HTMLElement | null } | null;

// "Adjust stock" from the edit page: the item page opens this dialog on arrival (kept out of the URL, so a reload doesn't reopen it)
let adjustOnArrival: string | null = null;
export function markAdjustOnArrival(item_id: string) {
  adjustOnArrival = item_id;
}
export const isAdjustMarked = (item_id: string) => adjustOnArrival === item_id;
export function clearAdjustMark() {
  adjustOnArrival = null;
}

const FORM_ID = "adjust-stock";

type Type = { value: AdjustmentType; title: string; text: string; quantity: string };
// No "Initial stock": opening stock is set on the item when it is created, and inventory refuses it here
const TYPES: Type[] = [
  { value: "STOCK_INCREASE", title: adjustDialog.typeIncreaseTitle, text: adjustDialog.typeIncreaseText, quantity: adjustDialog.quantityIncrease },
  { value: "STOCK_DECREASE", title: adjustDialog.typeDecreaseTitle, text: adjustDialog.typeDecreaseText, quantity: adjustDialog.quantityDecrease },
  { value: "STOCK_CORRECTION", title: adjustDialog.typeCorrectionTitle, text: adjustDialog.typeCorrectionText, quantity: adjustDialog.quantityCorrection },
];

export function AdjustStockDialog({ state, onClose }: { state: AdjustState; onClose: () => void }) {
  const [last, setLast] = useState(state);
  if (state && state !== last) setLast(state);
  const shown = state ?? last;
  const [pending, setPending] = useState(false);
  if (!shown) return null;
  const opener = shown.opener;
  return (
    <AppDialog
      icon={<PackageIcon />}
      closeLabel={labels.close}
      open={state !== null}
      onOpenChange={(open) => !open && !pending && onClose()}
      pending={pending}
      className="sm:max-w-xl"
      finalFocus={() => (opener && opener.isConnected && opener.offsetParent !== null ? opener : true)}
      title={adjustDialog.title}
      description={adjustDialog.text}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {adjustDialog.cancel}
          </Button>
          <PendingButton compact form={FORM_ID} pending={pending}>
            {adjustDialog.save}
          </PendingButton>
        </>
      }
    >
      <AdjustForm key={`${shown.item_id ?? "none"}-${shown.branch_id ?? "any"}-${state === null ? "closed" : "open"}`} preset={shown.item_id} presetBranch={shown.branch_id} pending={pending} setPending={setPending} onDone={onClose} />
    </AppDialog>
  );
}

function AdjustForm({ preset, presetBranch, pending, setPending, onDone }: { preset?: string; presetBranch?: string; pending: boolean; setPending: (pending: boolean) => void; onDone: () => void }) {
  const viewer = useViewer(null);
  const { rows, reload } = useItemRows();
  const { rows: people } = useBusinessRows();
  const branches = useMemo(() => orderBranches(people.branches.filter((branch) => branch.is_active)), [people.branches]);
  const items = useMemo(() => [...rows.items].sort((a, b) => byText(a.item_name, b.item_name)), [rows.items]);
  const itemOptions = useMemo(() => items.map((i) => ({ value: i.item_id, label: i.item_name, hint: i.sku ?? undefined })), [items]);

  const [choice, setChoice] = useState(presetBranch ?? "");
  const [item_id, setItemId] = useState(preset ?? "");
  const [type, setType] = useState<AdjustmentType>("STOCK_INCREASE");
  const [quantityText, setQuantityText] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<AdjustmentErrors & { branch_id?: string; item_id?: string }>({});
  // A refused save stays in the dialog until something changes (a toast went by in seconds)
  const [saveError, setSaveError] = useState<string | null>(null);

  const branch_id = viewer.scope.locked ? (viewer.scope.branch_id ?? "") : branches.some((branch) => branch.branch_id === choice) ? choice : "";
  const branch = people.branches.find((b) => b.branch_id === branch_id);
  const item = rows.items.find((row) => row.item_id === item_id);
  const unit = rows.units.find((row) => row.unit_id === item?.unit_id);
  const current = item && branch_id ? stockQuantity(rows.item_stocks, item.item_id, branch_id) : 0;
  const active = TYPES.find((t) => t.value === type)!;
  const needsReason = type === "STOCK_DECREASE" || type === "STOCK_CORRECTION";

  const entered = parseQuantity(quantityText);
  const after =
    item && branch_id && entered !== null
      ? type === "STOCK_CORRECTION"
        ? entered
        : type === "STOCK_DECREASE"
          ? round3(current - entered)
          : round3(current + entered)
      : null;
  const short = type === "STOCK_DECREASE" && after !== null && after < 0;
  const below = after !== null && !short && item?.minimum_stock != null && after <= item.minimum_stock;

  const clear = (field: keyof typeof errors) => setErrors((previous) => ({ ...previous, [field]: undefined }));

  function focusFirst(form: HTMLFormElement, next: typeof errors) {
    const field = (["branch_id", "item_id", "type", "quantity", "reason"] as const).find((name) => next[name]);
    if (!field) return;
    form.querySelector<HTMLElement>(`[data-field="${field}"], [name="${field}"]`)?.focus();
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const next: typeof errors = {};
    if (!branch_id) next.branch_id = fieldErrors.branchRequired;
    if (!item) next.item_id = fieldErrors.itemRequired;
    if (item) {
      // Without a branch there is no stock to check against, so only the rules that don't need it run
      const checked = checkAdjustment({
        type,
        quantityText,
        reason,
        allows_decimals: item.allows_decimals ?? false,
        current: branch_id ? current : Number.MAX_SAFE_INTEGER,
        hasMovement: branch_id ? hasMovementAt(rows.stock_movements, item.item_id, branch_id) : false,
        branch_name: branch?.branch_name ?? "",
        unit_name: unit?.unit_name ?? "",
      });
      Object.assign(next, checked.errors);
      if (!next.branch_id && !next.type && !next.quantity && !next.reason) {
        setErrors({});
        setSaveError(null);
        setPending(true);
        void (async () => {
          const result = await createAdjustmentAction({
            branch_id,
            item_id: item.item_id,
            adjustment_type: type,
            quantity: checked.quantity!,
            reason: reason.trim() || null,
          }).catch(() => null);
          if (!result || !result.ok) {
            setPending(false);
            setSaveError(result && !result.ok && result.message ? result.message : adjustDialog.saveFailedText);
            return;
          }
          await reload();
          setPending(false);
          notify({ title: toasts.stockAdjusted.title });
          onDone();
        })();
        return;
      }
    }
    setErrors(next);
    focusFirst(form, next);
  }

  return (
    <Form id={FORM_ID} onSubmit={submit} onChange={() => setSaveError(null)} className="flex flex-col gap-4">
      {saveError ? (
        <div role="alert" data-slot="save-error" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
          <p className="font-medium">{adjustDialog.saveFailed}</p>
          <p className="text-muted-foreground">{saveError}</p>
        </div>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        {viewer.scope.locked ? (
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">{adjustDialog.branch}</span>
            <p data-slot="fixed-branch" className="flex h-10 items-center rounded-lg border bg-muted/40 px-3 text-sm">
              {branch?.branch_name}
            </p>
          </div>
        ) : (
          <Choice
            field="branch_id"
            label={adjustDialog.branch}
            placeholder={adjustDialog.choose}
            value={branch_id}
            options={branches.map((b) => ({ value: b.branch_id, label: b.branch_name }))}
            error={errors.branch_id}
            disabled={pending}
            onChange={(value) => {
              setChoice(value);
              clear("branch_id");
            }}
          />
        )}
        <Field.Root name="item_id" disabled={pending} className="flex min-w-0 flex-col items-stretch gap-1.5">
          <div className="flex items-baseline gap-2">
            <Field.Label className="text-sm font-medium" nativeLabel={false} render={<span id="adjust-item-label" />}>
              {adjustDialog.item}
            </Field.Label>
            <RequiredMark />
          </div>
          {/* Searchable: a business can have thousands of items */}
          <OptionCombobox
            field="item_id"
            label={adjustDialog.item}
            placeholder={adjustDialog.searchItem}
            noMatch={adjustDialog.noItemMatch}
            value={item_id === "" ? null : item_id}
            options={itemOptions}
            invalid={Boolean(errors.item_id)}
            disabled={pending}
            onChange={(value) => {
              setItemId(value ?? "");
              clear("item_id");
            }}
          />
          {errors.item_id ? <p className="text-sm text-destructive">{errors.item_id}</p> : null}
        </Field.Root>
      </div>

      <Field.Root name="adjustment_type" disabled={pending} className="flex flex-col gap-1.5">
        <Field.Label className="text-sm font-medium" nativeLabel={false} render={<span id="adjustment-type-label" />}>
          {adjustDialog.typeLegend}
        </Field.Label>
        <RadioGroup
          aria-labelledby="adjustment-type-label"
          value={type}
          disabled={pending}
          onValueChange={(next) => {
            setType(next as AdjustmentType);
            setQuantityText("");
            setErrors({});
            setSaveError(null);
          }}
          className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2"
        >
          {TYPES.map((option) => (
            <label
              key={option.value}
              data-type={option.value}
              className={cn(
                "flex min-h-14 items-start gap-3 rounded-lg border bg-background p-3 text-left transition-colors hover:bg-muted/50",
                "has-[[data-checked]]:border-primary has-[[data-checked]]:bg-accent/60",
                "has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
              )}
            >
              <RadioGroupItem value={option.value} aria-label={option.title} data-field="type" className="mt-0.5" />
              <span className="flex min-w-0 flex-col">
                <span className="text-sm font-medium">{option.title}</span>
                <span className="text-xs text-muted-foreground">{option.text}</span>
              </span>
            </label>
          ))}
        </RadioGroup>
        {errors.type ? <p className="text-sm text-destructive">{errors.type}</p> : null}
      </Field.Root>

      <TextField
        name="quantity"
        compact
        label={active.quantity}
        aria-required="true"
        inputMode="decimal"
        autoComplete="off"
        value={quantityText}
        disabled={pending}
        error={errors.quantity}
        onChange={(event) => {
          setQuantityText(event.target.value);
          clear("quantity");
        }}
      />

      <Field.Root name="reason" disabled={pending} className="flex flex-col items-stretch gap-1.5">
        <div className="flex items-baseline gap-2">
          <Field.Label className="text-sm font-medium">{adjustDialog.reason}</Field.Label>
          {needsReason ? <RequiredMark /> : <span className="text-sm text-muted-foreground">{labels.optional}</span>}
        </div>
        <Field.Control
          render={
            <Textarea
              name="reason"
              rows={2}
              value={reason}
              aria-invalid={errors.reason ? true : undefined}
              aria-required={needsReason ? "true" : undefined}
              onChange={(event) => {
                setReason(event.target.value);
                clear("reason");
              }}
              className="min-h-16 text-sm"
            />
          }
        />
        {errors.reason ? <p className="text-sm text-destructive">{errors.reason}</p> : null}
      </Field.Root>

      {item && branch_id ? (
        <div data-slot="preview" className="flex flex-col gap-1 rounded-lg border bg-muted/40 p-3 text-sm">
          <p className="font-numeric tabular-nums">
            {fill(adjustDialog.previewStock, {
              branch_name: branch?.branch_name ?? "",
              from: `${formatQuantity(current)} ${unit?.unit_name ?? ""}`.trim(),
              to: after === null ? "—" : `${formatQuantity(after)} ${unit?.unit_name ?? ""}`.trim(),
            })}
          </p>
          {short ? (
            <p role="status" className="flex items-center gap-2 text-destructive">
              <AlertTriangleIcon aria-hidden="true" className="size-4 shrink-0" />
              {adjustDialog.previewShort}
            </p>
          ) : below ? (
            <p role="status" className="flex items-center gap-2">
              <AlertTriangleIcon aria-hidden="true" className="size-4 shrink-0 text-chart-3" />
              {fill(adjustDialog.previewBelow, { n: formatQuantity(item.minimum_stock!) })}
            </p>
          ) : null}
        </div>
      ) : null}
    </Form>
  );
}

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
  return (
    <Field.Root name={field} disabled={disabled} className="flex min-w-0 flex-col items-stretch gap-1.5">
      <div className="flex items-baseline gap-2">
        <Field.Label className="text-sm font-medium">{label}</Field.Label>
        <RequiredMark />
      </div>
      <Select value={value === "" ? null : value} items={options} onValueChange={(next) => onChange(String(next ?? ""))}>
        <SelectTrigger data-size="field" data-field={field} className="h-10 w-full" aria-invalid={error ? true : undefined} aria-required="true">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false} className="min-w-64">
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value} className="min-h-10">
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </Field.Root>
  );
}
