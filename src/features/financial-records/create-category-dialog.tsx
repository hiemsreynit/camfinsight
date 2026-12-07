"use client";

import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { useState } from "react";
import { CheckIcon, TagIcon } from "lucide-react";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { TextField } from "@/components/shared/text-field";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import { billForm, categoriesPage, fill, labels } from "./content";
import { sameName, LIMITS } from "./rules";
import { createCategory } from "./financial-service";
import { useFinanceCall } from "./use-finance-call";

export type CategoryDialogMode = "bill" | "page";

export function CreateCategoryDialog({
  open,
  mode,
  typePreset = "EXPENSE",
  onClose,
  onCreated,
}: {
  open: boolean;
  mode: CategoryDialogMode;
  typePreset?: "INCOME" | "EXPENSE";
  onClose: () => void;
  onCreated?: (category_id: string) => void;
}) {
  const { rows } = useFinanceRows();
  const call = useFinanceCall();
  const [name, setName] = useState("");
  const [type, setType] = useState<"INCOME" | "EXPENSE">(typePreset);
  const [serverError, setServerError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  const reset = () => {
    setName("");
    setType(typePreset);
    setServerError(null);
    setTouched(false);
  };
  const close = () => {
    reset();
    onClose();
  };

  const trimmed = name.trim();
  const taken = trimmed !== "" && rows.categories.some((category) => category.category_type === type && sameName(category.category_name, trimmed));
  const takenText = fill(categoriesPage.taken, { article: categoriesPage.articles[type], name: trimmed });
  const error = taken ? takenText : serverError ? serverError : touched && trimmed === "" ? categoriesPage.nameRequired : undefined;
  const pending = call.isPending("category");
  const title = mode === "bill" ? billForm.createCategoryDialog.title : categoriesPage.addDialog.title;
  const description = mode === "bill" ? billForm.createCategoryDialog.text : categoriesPage.addDialog.text;
  const note = mode === "bill" ? billForm.createCategoryDialog.note : categoriesPage.addDialog.note;

  const submit = () => {
    setTouched(true);
    if (trimmed === "" || taken) return;
    call.run("category", (current, caller) => createCategory(current, caller, { category_name: trimmed, category_type: type }), {
      refreshBanking: false,
      onOk: (answer) => {
        const created = answer.data!;
        if (mode === "page") notify({ title: categoriesPage.created.title, text: fill(categoriesPage.created.text, { name: created.category_name }) });
        onCreated?.(created.category_id);
        close();
      },
      onError: (answer) => {
        if (answer.code === "CATEGORY_NAME_EXISTS" || answer.code === "CATEGORY_NAME_TAKEN") {
          setServerError(takenText);
          return true;
        }
        if (answer.fields?.category_name) {
          setServerError(categoriesPage.nameRequired);
          return true;
        }
      },
    });
  };

  return (
    <AppDialog
      open={open}
      onOpenChange={(next) => !next && close()}
      pending={pending}
      closeLabel={labels.close}
      icon={<TagIcon />}
      title={title}
      description={description}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={close}>
            {labels.cancel}
          </Button>
          <PendingButton type="button" compact pending={pending} disabled={taken || (touched && trimmed === "")} onClick={submit}>
            {pending ? null : <CheckIcon aria-hidden="true" />}
            {mode === "bill" ? billForm.createCategoryDialog.title : categoriesPage.addDialog.confirm}
          </PendingButton>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <TextField
          name="category_name"
          label={categoriesPage.addDialog.name}
          compact
          aria-required="true"
          value={name}
          maxLength={LIMITS.categoryName}
          error={error}
          onChange={(event) => {
            setName(event.target.value);
            setServerError(null);
            setTouched(true);
          }}
        />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">{categoriesPage.addDialog.type}</legend>
          <RadioGroup value={type} onValueChange={(next) => setType(next as "INCOME" | "EXPENSE")} aria-label={categoriesPage.addDialog.type} className="flex gap-6">
            {(["INCOME", "EXPENSE"] as const).map((value) => (
              <label key={value} className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
                <Radio.Root value={value} className="flex size-5 shrink-0 items-center justify-center rounded-full border border-input bg-background data-checked:border-primary">
                  <Radio.Indicator className="size-2.5 rounded-full bg-primary" />
                </Radio.Root>
                {categoriesPage.types[value]}
              </label>
            ))}
          </RadioGroup>
        </fieldset>
        <p className="text-sm text-muted-foreground">{note}</p>
      </form>
    </AppDialog>
  );
}
