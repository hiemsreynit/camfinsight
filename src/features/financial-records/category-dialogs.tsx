"use client";

import { useState } from "react";
import { CheckIcon, ToggleLeftIcon, TriangleAlertIcon, Trash2Icon, TagIcon } from "lucide-react";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { TextField } from "@/components/shared/text-field";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import { THIS_MONTH } from "@/lib/finance-figures";
import { formatMonthShort } from "@/lib/format";
import { fill, labels, categoriesPage } from "./content";
import { LIMITS, sameName } from "./rules";
import { deleteCategory, updateCategory, type CategoryItem } from "./financial-service";
import { useFinanceCall } from "./use-finance-call";

export function TurnOffCategoryDialog({ category, onClose, onDone }: { category: CategoryItem; onClose: () => void; onDone?: () => void }) {
  const call = useFinanceCall();
  const pending = call.isPending("turn-off");
  const copy = categoriesPage.turnOff;
  const subtitle = category.used_by === null
    ? fill(copy.subtitleUnavailable, { type: categoriesPage.types[category.category_type] })
    : fill(copy.subtitle, { type: categoriesPage.types[category.category_type], n: category.used_by });
  return (
    <AppDialog
      open
      onOpenChange={(next) => !next && onClose()}
      pending={pending}
      closeLabel={labels.close}
      icon={<ToggleLeftIcon />}
      title={fill(copy.title, { name: category.category_name })}
      description={subtitle}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {labels.cancel}
          </Button>
          <PendingButton
            type="button"
            compact
            pending={pending}
            onClick={() =>
              call.run("turn-off", (rows, caller) => updateCategory(rows, caller, category.category_id, { is_active: false }), {
                refreshBanking: false,
                onOk: () => {
                  onClose();
                  onDone?.();
                },
              })
            }
          >
            {pending ? null : <ToggleLeftIcon aria-hidden="true" />}
            {copy.confirm}
          </PendingButton>
        </>
      }
    >
      <p className="text-sm text-muted-foreground">{fill(copy.text, { name: category.category_name })}</p>
    </AppDialog>
  );
}

export function EditCategoryDialog({ category, onClose }: { category: CategoryItem; onClose: () => void }) {
  const { rows } = useFinanceRows();
  const call = useFinanceCall();
  const [name, setName] = useState(category.category_name);
  const [serverError, setServerError] = useState<string | null>(null);
  const trimmed = name.trim();
  const taken = trimmed !== "" && rows.categories.some((row) => row.category_id !== category.category_id && row.category_type === category.category_type && sameName(row.category_name, trimmed));
  const takenText = fill(categoriesPage.taken, { article: categoriesPage.articles[category.category_type === "INCOME" ? "INCOME" : "EXPENSE"], name: trimmed });
  const error = taken ? takenText : serverError ?? (trimmed === "" ? categoriesPage.nameRequired : undefined);
  const pending = call.isPending("edit-category");
  const changed = trimmed !== category.category_name;
  const submit = () => {
    if (error || !changed) return;
    call.run("edit-category", (current, caller) => updateCategory(current, caller, category.category_id, { category_name: trimmed }), {
      refreshBanking: false,
      onOk: () => onClose(),
      onError: (answer) => {
        if (answer.code === "CATEGORY_NAME_EXISTS" || answer.code === "CATEGORY_NAME_TAKEN") {
          setServerError(takenText);
          return true;
        }
      },
    });
  };
  return (
    <AppDialog
      open
      onOpenChange={(next) => !next && onClose()}
      pending={pending}
      closeLabel={labels.close}
      icon={<TagIcon />}
      title={fill(categoriesPage.editTitle, { name: category.category_name })}
      description={categoriesPage.editText}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {labels.cancel}
          </Button>
          <PendingButton type="button" compact pending={pending} disabled={Boolean(error) || !changed} onClick={submit}>
            {pending ? null : <CheckIcon aria-hidden="true" />}
            {categoriesPage.save}
          </PendingButton>
        </>
      }
    >
      <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <TextField name="category_name" label={categoriesPage.addDialog.name} compact aria-required="true" value={name} maxLength={LIMITS.categoryName} error={error} onChange={(event) => { setName(event.target.value); setServerError(null); }} />
        <p className="text-sm text-muted-foreground">{categoriesPage.types[category.category_type]}</p>
        <p className="text-sm text-muted-foreground">{category.used_by === null ? categoriesPage.metricsUnavailable : fill(categoriesPage.editNote, { n: category.used_by })}</p>
      </form>
    </AppDialog>
  );
}

export function DeleteCategoryDialog({ category, onClose, onTurnOff }: { category: CategoryItem; onClose: () => void; onTurnOff: () => void }) {
  const call = useFinanceCall();
  const pending = call.isPending("delete-category");
  if (category.used_by !== null && category.used_by > 0) {
    const copy = categoriesPage.blockedDelete;
    const month = formatMonthShort(THIS_MONTH).split(" ")[0];
    return (
      <AppDialog
        open
        onOpenChange={(next) => !next && onClose()}
        closeLabel={labels.close}
        icon={<TriangleAlertIcon />}
        iconTone="warning"
        title={fill(copy.title, { name: category.category_name })}
        description={fill(copy.subtitle, { n: category.used_by, m: category.used_in_month ?? categoriesPage.metricsUnavailableShort, month })}
        footer={
          <>
            <Button type="button" variant="outline" className="h-10 px-4" onClick={onClose}>
              {labels.close}
            </Button>
            {category.is_active ? (
              <Button type="button" className="h-10 gap-2 px-4" onClick={onTurnOff}>
                <ToggleLeftIcon aria-hidden="true" />
                {copy.action}
              </Button>
            ) : null}
          </>
        }
      >
        <p className="text-sm text-muted-foreground">{copy.text}</p>
      </AppDialog>
    );
  }
  if (category.rule_count !== null && category.rule_count > 0) {
    const copy = categoriesPage.blockedDeleteRules;
    return (
      <AppDialog
        open
        onOpenChange={(next) => !next && onClose()}
        closeLabel={labels.close}
        icon={<TriangleAlertIcon />}
        iconTone="warning"
        title={fill(copy.title, { name: category.category_name })}
        description={fill(copy.subtitle, { n: category.rule_count })}
        footer={<Button type="button" variant="outline" className="h-10 px-4" onClick={onClose}>{labels.close}</Button>}
      >
        <p className="text-sm text-muted-foreground">{copy.text}</p>
      </AppDialog>
    );
  }
  const copy = categoriesPage.deleteDialog;
  return (
    <AppDialog
      open
      onOpenChange={(next) => !next && onClose()}
      pending={pending}
      closeLabel={labels.close}
      icon={<Trash2Icon />}
      iconTone="destructive"
      title={fill(copy.title, { name: category.category_name })}
      description={fill(copy.subtitle, { type: categoriesPage.types[category.category_type] })}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {categoriesPage.keep}
          </Button>
          <PendingButton
            type="button"
            compact
            variant="destructive"
            pending={pending}
            onClick={() =>
              call.run("delete-category", (rows, caller) => deleteCategory(rows, caller, category.category_id), {
                refreshBanking: false,
                onOk: () => {
                  notify({ title: categoriesPage.deleted.title, text: fill(categoriesPage.deleted.text, { name: category.category_name }) });
                  onClose();
                },
              })
            }
          >
            {pending ? null : <Trash2Icon aria-hidden="true" />}
            {copy.confirm}
          </PendingButton>
        </>
      }
    >
      <p className="text-sm text-muted-foreground">{fill(copy.text, { name: category.category_name })}</p>
    </AppDialog>
  );
}
