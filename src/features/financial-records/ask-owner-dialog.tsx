"use client";

import { MessageSquareIcon } from "lucide-react";
import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { TextField } from "@/components/shared/text-field";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { businessUserName } from "@/lib/business-rows";
import { askOwner, billForm, categoriesPage, fill, labels } from "./content";
import { LIMITS, sameName } from "./rules";
import { createCategoryRequest, listCategories } from "./financial-service";
import { useFinanceCall } from "./use-finance-call";
import { useViewer } from "./use-viewer";

export function AskOwnerDialog({ onClose }: { onClose: () => void }) {
  const call = useFinanceCall();
  const { rows } = useFinanceRows();
  const { rows: businessRows } = useBusinessRows();
  const viewer = useViewer(null);
  const [name, setName] = useState("");
  const [type, setType] = useState<"INCOME" | "EXPENSE" | "">("");
  const [message, setMessage] = useState("");
  const [touched, setTouched] = useState(false);
  const owner = businessUserName(businessRows, businessRows.owner.user_id);
  const taken = type === "" || name.trim() === "" || !viewer.user ? undefined : listCategories(rows, { user: viewer.user }, { category_type: type, active_only: true }).data?.items.find((item) => sameName(item.category_name, name));
  const problems = [name.trim() === "" || taken ? "category_name" : null, type === "" ? "category_type" : null, message.length > LIMITS.note ? "message" : null].filter(Boolean) as string[];
  const pending = call.isPending("ask-owner");
  const show = touched;
  const submit = () => {
    setTouched(true);
    if (problems.length > 0) return;
    call.run("ask-owner", (rows, caller) => createCategoryRequest(rows, caller, { category_name: name, category_type: type === "" ? null : type, message: message.trim() === "" ? null : message.trim() }), {
      refreshBanking: false,
      onOk: () => {
        notify({ title: askOwner.sent.title, text: fill(askOwner.sent.text, { owner, name: name.trim() }) });
        onClose();
      },
    });
  };
  return (
    <AppDialog
      icon={<MessageSquareIcon />}
      open
      onOpenChange={(next) => !next && onClose()}
      pending={pending}
      closeLabel={labels.close}
      title={askOwner.title}
      description={fill(askOwner.onlyOwner, { owner })}
      footer={
        <>
          {show && problems.length > 0 ? (
            <p role="status" className="mr-auto self-center text-sm text-destructive">
              {fill(problems.length === 1 ? askOwner.bannerOne : askOwner.banner, { n: problems.length })}
            </p>
          ) : null}
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {labels.cancel}
          </Button>
          <PendingButton type="button" compact pending={pending} disabled={problems.length > 0} onClick={submit}>
            {askOwner.send}
          </PendingButton>
        </>
      }
    >
      <p className="text-sm text-muted-foreground">{fill(askOwner.text, { owner })}</p>
      <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <TextField name="category_name" label={askOwner.name} compact aria-required="true" value={name} maxLength={LIMITS.categoryName} error={taken ? fill(askOwner.duplicate, { name: taken.category_name }) : show && name.trim() === "" ? askOwner.nameEmpty : undefined} onChange={(event) => { setName(event.target.value); setTouched(true); }} />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">{askOwner.type}</legend>
          <RadioGroup value={type} onValueChange={(next) => { setType(next as "INCOME" | "EXPENSE"); setTouched(true); }} aria-label={askOwner.type} className="flex gap-6">
            {(["INCOME", "EXPENSE"] as const).map((value) => (
              <label key={value} className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
                <Radio.Root value={value} className="flex size-5 shrink-0 items-center justify-center rounded-full border border-input bg-background data-checked:border-primary">
                  <Radio.Indicator className="size-2.5 rounded-full bg-primary" />
                </Radio.Root>
                {categoriesPage.types[value]}
              </label>
            ))}
          </RadioGroup>
          {show && type === "" ? <p className="text-sm text-destructive">{fill(billForm.choose, { field: "type" })}</p> : null}
        </fieldset>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="ask_message" className="flex items-baseline gap-2 text-sm font-medium">
            {askOwner.message}
            <span className="font-normal text-muted-foreground">{labels.optional}</span>
          </label>
          <Textarea id="ask_message" name="message" value={message} onChange={(event) => setMessage(event.target.value)} />
        </div>
      </form>
    </AppDialog>
  );
}
