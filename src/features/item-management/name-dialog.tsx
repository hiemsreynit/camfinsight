"use client";

import { TagIcon } from "lucide-react";
import { Form } from "@base-ui/react/form";
import { useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { TextField } from "@/components/shared/text-field";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import { usePending } from "@/lib/use-pending";
import { categoriesTab, fieldErrors, fill, labels, toasts, unitsTab } from "./content";
import { createItemCategoryAction, updateItemCategoryAction, createUnitAction, updateUnitAction } from "./actions";
import { useItemRows } from "./item-rows-provider";
import { LIMITS, categoryNameError, isCategoryNameTaken, unitNameError } from "./rules";

export type NameKind = "categories" | "units";
export type NameDialogState = { kind: NameKind; id: string | null; opener: HTMLElement | null } | null;

const FORM_ID = "name-form";

export function NameDialog({ state, onClose }: { state: NameDialogState; onClose: () => void }) {
  const [last, setLast] = useState(state);
  if (state && state !== last) setLast(state);
  const shown = state ?? last;
  const { pending, run } = usePending(0);
  if (!shown) return null;
  const copy = shown.kind === "categories" ? categoriesTab : unitsTab;
  const editing = shown.id !== null;
  const opener = shown.opener;
  return (
    <AppDialog
      icon={<TagIcon />}
      closeLabel={labels.close}
      open={state !== null}
      onOpenChange={(open) => !open && !pending && onClose()}
      pending={pending}
      finalFocus={() => (opener && opener.isConnected && opener.offsetParent !== null ? opener : true)}
      title={editing ? copy.dialogTitleEdit : copy.dialogTitleAdd}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {labels.cancel}
          </Button>
          <PendingButton compact form={FORM_ID} pending={pending}>
            {editing ? labels.saveChanges : copy.add}
          </PendingButton>
        </>
      }
    >
      <NameForm key={`${shown.kind}-${shown.id ?? "new"}-${state === null ? "closed" : "open"}`} kind={shown.kind} id={shown.id} pending={pending} run={run} onDone={onClose} />
    </AppDialog>
  );
}

function NameForm({ kind, id, pending, run, onDone }: { kind: NameKind; id: string | null; pending: boolean; run: (answer: () => void) => void; onDone: () => void }) {
  const { rows, reload } = useItemRows();
  const copy = kind === "categories" ? categoriesTab : unitsTab;
  const current = id === null ? undefined : kind === "categories" ? rows.item_categories.find((c) => c.item_category_id === id)?.item_category_name : rows.units.find((u) => u.unit_id === id)?.unit_name;
  const [name, setName] = useState(current ?? "");
  const [error, setError] = useState<string | undefined>();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const blank = kind === "categories" ? categoryNameError(name) : unitNameError(name);
    if (blank) {
      setError(blank);
      form.querySelector<HTMLElement>("input")?.focus();
      return;
    }
    // Returned, so the double-submit guard holds until the save is done
    run(() => { return (async () => {
      if (kind === "categories" && isCategoryNameTaken(rows.item_categories, name, id ?? undefined)) {
        setError(fill(fieldErrors.categoryNameTaken, { item_category_name: name.trim() }));
        form.querySelector<HTMLElement>("input")?.focus();
        return;
      }
      if (kind === "categories") {
        const result = id === null
          ? await createItemCategoryAction({ item_category_name: name.trim() })
          : await updateItemCategoryAction(id, { item_category_name: name.trim() });
        if (!result.ok) { setError(result.message); return; }
        await reload();
        notify({ title: id === null ? toasts.categoryAdded.title : toasts.categoryUpdated.title });
      } else {
        const result = id === null
          ? await createUnitAction({ unit_name: name.trim() })
          : await updateUnitAction(id, { unit_name: name.trim() });
        if (!result.ok) { setError(result.message); return; }
        await reload();
        notify({ title: id === null ? toasts.unitAdded.title : toasts.unitUpdated.title });
      }
      onDone();
    })(); });
  }

  return (
    <Form id={FORM_ID} onSubmit={submit} className="flex flex-col gap-4">
      <TextField
        name={kind === "categories" ? "item_category_name" : "unit_name"}
        compact
        label={copy.nameLabel}
        maxLength={kind === "categories" ? LIMITS.categoryName : LIMITS.unitName}
        aria-required="true"
        autoComplete="off"
        value={name}
        disabled={pending}
        error={error}
        onChange={(event) => {
          setName(event.target.value);
          setError(undefined);
        }}
      />
    </Form>
  );
}
