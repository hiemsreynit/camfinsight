"use client";

import { Form } from "@base-ui/react/form";
import { useCallback, useEffect, useState } from "react";
import { TextField } from "@/components/shared/text-field";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ChoiceField } from "@/features/item-management/choice-field";
import { fieldErrors as itemFieldErrors } from "@/features/item-management/content";
import type { ItemFields } from "@/features/item-management/item-rows";
import { byText } from "@/features/item-management/queries";
import { LIMITS, categoryChoiceError, itemNameError, parseMoney, priceError, unitChoiceError, usdEquivalent } from "@/features/item-management/rules";
import type { Currency } from "@/lib/types/financial-accounts";
import type { ShopifyOrderLine } from "@/lib/types/integrations";
import { createItemForm, loadError } from "./content";
import { itemChoicesAction, myBusinessAction } from "./actions";
import { Notice } from "./notice";

export const CREATE_ITEM_FORM_ID = "create-item-form";

type Field = "item_name" | "sku" | "selling_price" | "item_category_id" | "unit_id" | "cost_price";
/** A refusal under a field, or `form` for one that belongs to no field (the service's own words, shown above the fields) */
type Errors = Partial<Record<Field | "form", string>>;
const ORDER: readonly Field[] = ["item_name", "sku", "selling_price", "item_category_id", "unit_id", "cost_price"];

const currencyOf = (currency: string): Currency => (currency === "KHR" ? "KHR" : "USD");

/** `onSave` is given the fields and a way to show a refusal under a field once the answer has come */
export type SaveItem = (fields: ItemFields, refuse: (errors: Errors) => void) => void;

type Choice = { value: string; label: string };
type Choices = { categories: Choice[]; units: Choice[]; rate: number };

function useChoices(): { state: "loading" | "ready" | "error"; choices: Choices | null; retry: () => void } {
  const [served, setServed] = useState<Choices | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => {
    setState("loading");
    setAttempt((count) => count + 1);
  }, []);
  useEffect(() => {
    let current = true;
    void Promise.all([itemChoicesAction(), myBusinessAction()]).then(([lists, business]) => {
      if (!current) return;
      if (!lists.ok || !business.ok) {
        setState("error");
        return;
      }
      setServed({
        categories: lists.data.categories.map((row) => ({ value: row.item_category_id, label: row.item_category_name })).sort((a, b) => byText(a.label, b.label)),
        units: lists.data.units.map((row) => ({ value: row.unit_id, label: row.unit_name })).sort((a, b) => byText(a.label, b.label)),
        rate: business.data.exchange_rate,
      });
      setState("ready");
    });
    return () => {
      current = false;
    };
  }, [attempt]);
  return { state, choices: served, retry };
}

export function CreateItemForm({ line, currency, pending, onSave }: { line: ShopifyOrderLine; currency: string; pending: boolean; onSave: SaveItem }) {
  const { state, choices, retry } = useChoices();
  if (state === "loading" || !choices) {
    return (
      <div data-slot="create-item-form" aria-busy="true" className="flex flex-col gap-4">
        {[0, 1, 2, 3].map((n) => (
          <Skeleton key={n} className="h-10 w-full" />
        ))}
      </div>
    );
  }
  if (state === "error") {
    return (
      <div data-slot="create-item-form" className="flex flex-col items-start gap-3">
        <Notice>{loadError.text}</Notice>
        <Button type="button" variant="outline" className="h-10 px-4" onClick={retry}>
          {loadError.tryAgain}
        </Button>
      </div>
    );
  }
  return <Fields line={line} currency={currency} pending={pending} onSave={onSave} choices={choices} />;
}

function Fields({ line, currency, pending, onSave, choices }: { line: ShopifyOrderLine; currency: string; pending: boolean; onSave: SaveItem; choices: Choices }) {
  const { categories, units, rate } = choices;
  const [values, setValues] = useState(() => ({
    item_name: line.title.slice(0, LIMITS.itemName),
    sku: (line.sku ?? "").trim().slice(0, LIMITS.sku),
    selling_price: usdEquivalent(line.price, currencyOf(currency), rate).toFixed(2),
    item_category_id: "",
    unit_id: "",
    cost_price: "0",
  }));
  const [errors, setErrors] = useState<Errors>({});

  const set = (field: Field, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined, form: undefined }));
  };
  const input = (field: "item_name" | "sku" | "selling_price" | "cost_price") => ({
    value: values[field],
    disabled: pending,
    error: errors[field],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => set(field, event.target.value),
  });

  function focusFirst(form: HTMLFormElement, next: Errors) {
    const key = ORDER.find((name) => next[name]);
    if (!key) form.querySelector<HTMLElement>('[data-tone]')?.focus();
    if (key) form.querySelector<HTMLElement>(`[name="${key}"], [data-field="${key}"]`)?.focus();
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const next: Errors = {
      item_name: itemNameError(values.item_name),
      selling_price: priceError(values.selling_price, itemFieldErrors.sellingPriceRequired),
      item_category_id: categoryChoiceError(values.item_category_id),
      unit_id: unitChoiceError(values.unit_id),
      cost_price: priceError(values.cost_price, itemFieldErrors.costPriceRequired),
    };
    setErrors(next);
    if (ORDER.some((name) => next[name])) {
      focusFirst(form, next);
      return;
    }
    onSave(
      {
        item_name: values.item_name,
        sku: values.sku,
        item_category_id: values.item_category_id,
        unit_id: values.unit_id,
        selling_price: parseMoney(values.selling_price) ?? 0,
        cost_price: parseMoney(values.cost_price) ?? 0,
        minimum_stock: null,
        allows_decimals: false,
      },
      (refused) => {
        setErrors(refused);
        focusFirst(form, refused);
      },
    );
  }

  return (
    <Form id={CREATE_ITEM_FORM_ID} onSubmit={submit} className="flex flex-col gap-4" data-slot="create-item-form">
      {errors.form ? <Notice>{errors.form}</Notice> : null}
      <TextField name="item_name" compact label={createItemForm.name} maxLength={LIMITS.itemName} aria-required="true" autoComplete="off" autoFocus {...input("item_name")} />
      <TextField name="sku" compact label={createItemForm.sku} hint={createItemForm.skuHint} maxLength={LIMITS.sku} autoComplete="off" {...input("sku")} />
      <TextField name="selling_price" compact label={createItemForm.sellingPrice} aria-required="true" inputMode="decimal" autoComplete="off" {...input("selling_price")} />
      <div className="grid gap-4 sm:grid-cols-2">
        <ChoiceField
          field="item_category_id"
          label={createItemForm.category}
          placeholder={createItemForm.placeholderCategory}
          value={values.item_category_id}
          options={categories}
          error={errors.item_category_id}
          disabled={pending}
          onChange={(value) => set("item_category_id", value)}
        />
        <ChoiceField
          field="unit_id"
          label={createItemForm.unit}
          placeholder={createItemForm.placeholderUnit}
          value={values.unit_id}
          options={units}
          error={errors.unit_id}
          disabled={pending}
          onChange={(value) => set("unit_id", value)}
        />
      </div>
      <TextField name="cost_price" compact label={createItemForm.costPrice} aria-required="true" inputMode="decimal" autoComplete="off" {...input("cost_price")} />
    </Form>
  );
}
