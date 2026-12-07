"use client";

import { Field } from "@base-ui/react/field";
import { Form } from "@base-ui/react/form";
import { LinkIcon, PlusIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox, ComboboxContent, ComboboxItem, ComboboxInput, ComboboxList } from "@/components/ui/combobox";
import { NO_FIGURE } from "@/lib/money";
import type { LinkAnswer, ShopifyOrderLine } from "@/lib/types/integrations";
import { useFocusAfterRender } from "@/lib/use-focus";
import { useItemRows } from "@/features/item-management/item-rows-provider";
import { createItemAction, linkRecordAction, searchItemsAction } from "./actions";
import { createItemForm, labels, linkDialog, toasts } from "./content";
import { CREATE_ITEM_FORM_ID, CreateItemForm, type SaveItem } from "./create-item-form";
import { replaceRecord } from "./integration-rows";
import { Notice } from "./notice";
import { useIntegrationRows } from "./integration-rows-provider";
import { formatRecordTotal, unmatchedLines } from "./record-text";
import type { LinkState } from "./use-record-actions";

const FORM_ID = "link-item-form";

export function LinkItemDialog({ state, onClose, onLinked }: { state: LinkState; onClose: () => void; onLinked?: (answer: LinkAnswer) => void }) {
  const [last, setLast] = useState(state);
  if (state && state !== last) setLast(state);
  const shown = state ?? last;
  if (!shown) return null;
  // Keyed by the request, so each open starts with no choice
  return <Body key={shown.key} open={state !== null} shown={shown} onClose={onClose} onLinked={onLinked} />;
}

type Option = { value: string; label: string; sku: string; create?: true };

const CREATE: Option = { value: "create-new-item", label: linkDialog.createItem, sku: "", create: true };

function Body({ open, shown, onClose, onLinked }: { open: boolean; shown: NonNullable<LinkState>; onClose: () => void; onLinked?: (answer: LinkAnswer) => void }) {
  const { rows, update, refresh } = useIntegrationRows();
  // The Items screens read the items once: a new item, and the stock an order moves, have to be read again
  const { reload: reloadItems } = useItemRows();
  const [callingLink, setCallingLink] = useState(false);
  const [callingSave, setCallingSave] = useState(false);
  const linking = callingLink;
  const saving = callingSave;
  const pending = linking || saving;
  // The service's refusal of Link and try again, shown above the lines (W13)
  const [refusal, setRefusal] = useState<string | null>(null);
  const { root, focusNext } = useFocusAfterRender();
  // The line whose Create new item form is open, if any
  const [creating, setCreating] = useState<ShopifyOrderLine | null>(null);
  const { record_id, opener } = shown;
  const record = rows.records.find((row) => row.shopify_order_record_id === record_id);
  // The lines that wait now, kept for as long as the dialog shows
  const [lines] = useState<ShopifyOrderLine[]>(() => (record ? unmatchedLines(record) : []));
  const currency = record?.currency ?? "USD";
  // The item chosen for each line, by line index; the whole option, because a served picker only holds what it last found
  const [choices, setChoices] = useState<Record<number, Option>>({});

  // The SKU is offered for a chosen item that has one, whose Shopify product has none: the next orders then match by SKU
  const [writeSku, setWriteSku] = useState(false);
  const skuOffer = (line: ShopifyOrderLine) => (choices[line.line_index]?.sku ?? "").trim() !== "" && !(line.sku ?? "").trim();
  const offered = lines.some(skuOffer);
  const chosen = Object.entries(choices).map(([line_index, option]) => {
    const line = lines.find((candidate) => candidate.line_index === Number(line_index));
    return { line_index: Number(line_index), item_id: option.value, ...(writeSku && line && skuOffer(line) ? { sku: option.sku.trim() } : {}) };
  });

  const save: SaveItem = (fields, refuse) => {
    const line = creating;
    if (!line) return;
    const chosenItem = (item_id: string) => {
      setChoices((current) => ({ ...current, [line.line_index]: { value: item_id, label: fields.item_name.trim(), sku: fields.sku.trim() } }));
      setCreating(null);
      focusNext(`fieldset[data-line="${line.line_index}"] input`);
    };
    setCallingSave(true);
    void createItemAction({
        item_name: fields.item_name.trim(),
        ...(fields.sku.trim() ? { sku: fields.sku.trim() } : {}),
        item_category_id: fields.item_category_id,
        unit_id: fields.unit_id,
        cost_price: fields.cost_price,
        selling_price: fields.selling_price,
    }).then((answer) => {
        setCallingSave(false);
        if (answer.ok) {
          void reloadItems();
          chosenItem(answer.data.item_id);
          return;
        }
        refuse(answer.code === "SKU_ALREADY_EXISTS" ? { sku: createItemForm.skuTaken } : { form: answer.message });
    });
  };

  function backToLines() {
    const line = creating;
    setCreating(null);
    if (line) focusNext(`fieldset[data-line="${line.line_index}"] input`);
  }

  // What the service answered (W13): the record takes its new state, the list is read again, and the toast says what happened
  function answered(answer: LinkAnswer) {
    update((current) => replaceRecord(current, answer.record));
    if (answer.record.status === "POSTED") void reloadItems();
    if (answer.record.status === "POSTED") notify({ title: answer.stock_moved === false ? toasts.linkedNoStock.title : toasts.retried.title });
    if (answer.sku_write) {
      const told = { WRITTEN: toasts.skuWritten, ALREADY_HAS_SKU: toasts.skuAlreadySet, SCOPE: toasts.skuScope, FAILED: toasts.skuFailed }[answer.sku_write];
      notify({ title: told.title, tone: answer.sku_write === "SCOPE" || answer.sku_write === "FAILED" ? "error" : "success" });
    }
    onLinked?.(answer);
    onClose();
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || chosen.length === 0) return;
    setRefusal(null);
    setCallingLink(true);
    void linkRecordAction(record_id, chosen).then(async (answer) => {
        setCallingLink(false);
        if (answer.ok) {
          answered(answer.data);
        } else if (answer.code === "RECORD_ALREADY_RESOLVED") {
          notify({ title: answer.message, tone: "error" });
          onClose();
        } else {
          setRefusal(answer.message);
        }
        await refresh();
    });
  }

  return (
    <AppDialog
      icon={<LinkIcon />}
      closeLabel={labels.close}
      open={open}
      onOpenChange={(next) => !next && onClose()}
      pending={pending}
      className="sm:max-w-xl"
      finalFocus={() => {
        // The button that opened the dialog, or the page's heading when the row has gone
        if (opener && opener.isConnected && opener.offsetParent !== null) return opener;
        return Array.from(document.querySelectorAll<HTMLElement>("h2")).find((heading) => heading.offsetParent !== null) ?? true;
      }}
      title={linkDialog.title}
      footer={
        creating ? (
          <>
            <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={backToLines}>
              {createItemForm.back}
            </Button>
            <PendingButton form={CREATE_ITEM_FORM_ID} compact pending={saving}>
              {createItemForm.save}
            </PendingButton>
          </>
        ) : (
          <>
            <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
              {linkDialog.cancel}
            </Button>
            {chosen.length > 0 ? (
              <PendingButton form={FORM_ID} compact pending={linking}>
                {linkDialog.confirm}
              </PendingButton>
            ) : null}
          </>
        )
      }
    >
      <div ref={root} className="flex flex-col gap-4">
        {creating ? (
          <>
            <h3 className="text-sm font-medium">{createItemForm.heading}</h3>
            <CreateItemForm key={creating.line_index} line={creating} currency={currency} pending={saving} onSave={save} />
          </>
        ) : (
          <Form id={FORM_ID} onSubmit={submit} className="flex flex-col gap-4" data-slot="link-form">
            {refusal ? <Notice>{refusal}</Notice> : null}
            {lines.map((line) => (
              <fieldset key={line.line_index} data-line={line.line_index} className="flex min-w-0 flex-col gap-3 rounded-lg border p-3">
                <legend className="max-w-full px-1 text-sm font-medium wrap-anywhere">{line.title}</legend>
                <dl className="grid grid-cols-3 gap-x-3 gap-y-1 text-sm">
                  <div className="min-w-0">
                    <dt className="text-muted-foreground">{linkDialog.sku}</dt>
                    <dd data-field="sku">{line.sku?.trim() ? line.sku : NO_FIGURE}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-muted-foreground">{linkDialog.quantity}</dt>
                    <dd data-field="quantity" className="font-numeric tabular-nums">
                      {line.quantity}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-muted-foreground">{linkDialog.price}</dt>
                    <dd data-field="price" className="font-numeric tabular-nums">
                      {formatRecordTotal(line.price, currency)}
                    </dd>
                  </div>
                </dl>
                <ItemPicker
                  line={line}
                  value={choices[line.line_index] ?? null}
                  disabled={pending}
                  onCreate={() => setCreating(line)}
                  onChange={(option) =>
                    setChoices((current) => {
                      const next = { ...current };
                      if (option === null) delete next[line.line_index];
                      else next[line.line_index] = option;
                      return next;
                    })
                  }
                />
                {choices[line.line_index] ? null : (
                  <Button type="button" variant="outline" className="h-10 w-fit px-3" disabled={pending} onClick={() => setCreating(line)}>
                    <PlusIcon aria-hidden="true" />
                    {linkDialog.createFromProduct}
                  </Button>
                )}
              </fieldset>
            ))}
            {offered ? (
              <label className="flex items-start gap-2.5 text-sm">
                <Checkbox checked={writeSku} onCheckedChange={(checked) => setWriteSku(checked === true)} disabled={pending} className="mt-0.5" />
                <span>{linkDialog.writeSku}</span>
              </label>
            ) : null}
          </Form>
        )}
      </div>
    </AppDialog>
  );
}

/** Avoid a request for every keystroke; the integration service has no debounce of its own. */
const SEARCH_MS = 300;

function ItemPicker({
  line,
  value,
  disabled,
  onChange,
  onCreate,
}: {
  line: ShopifyOrderLine;
  /** Current active items from the item service */
  value: Option | null;
  /** With a session the picker asks sales-service for the active items that match what is typed (W13) */
  disabled: boolean;
  onChange: (option: Option | null) => void;
  onCreate: () => void;
}) {
  const [found, setFound] = useState<Option[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef(0);
  function search(text: string) {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const ask = ++latest.current;
      void searchItemsAction(text).then((answer) => {
        // Only the last question's answer counts
        if (ask === latest.current && answer.ok) setFound(answer.data.map((item) => ({ value: item.item_id, label: item.item_name, sku: item.sku ?? "" })));
      });
    }, SEARCH_MS);
  }
  useEffect(() => {
    search("");
    return () => clearTimeout(timer.current);
  }, []);

  // The chosen item stays in the list, so the field can show it even when the typed words no longer find it
  const items = useMemo(() => {
    const base = found;
    return [...(value && !base.some((option) => option.value === value.value) ? [value, ...base] : base), CREATE];
  }, [found, value]);
  return (
    <Field.Root name={`line_${line.line_index}`} disabled={disabled} className="flex min-w-0 flex-col items-stretch gap-1.5">
      <Field.Label className="text-sm font-medium">{linkDialog.item}</Field.Label>
      <Combobox
        items={items}
        value={value}
        disabled={disabled}
        isItemEqualToValue={(a: Option, b: Option) => a.value === b.value}
        itemToStringLabel={(option: Option) => option.label}
        // The service finds the matches of a served picker; "Create new item" is always the last option, whatever is typed
        filter={null}
        onInputValueChange={(text: string) => {
          if (!value || text !== value.label) search(text);
        }}
        onValueChange={(option: Option | null) => {
          if (option?.create) {
            onCreate();
            return;
          }
          onChange(option);
        }}
      >
        <ComboboxInput showTrigger={false} placeholder={linkDialog.placeholder} data-field="item" className="h-10 w-full" disabled={disabled} />
        <ComboboxContent>
          <ComboboxList>
            {(option: Option) =>
              option.create ? (
                <ComboboxItem key={option.value} value={option} className="mt-1 min-h-10 border-t pt-1 font-medium">
                  <PlusIcon aria-hidden="true" />
                  {option.label}
                </ComboboxItem>
              ) : (
                <ComboboxItem key={option.value} value={option} className="min-h-10">
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-medium">{option.label}</span>
                    {option.sku ? <span className="truncate text-xs text-muted-foreground">{option.sku}</span> : null}
                  </span>
                </ComboboxItem>
              )
            }
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </Field.Root>
  );
}
