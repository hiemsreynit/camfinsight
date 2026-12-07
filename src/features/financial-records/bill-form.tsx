"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckIcon } from "lucide-react";
import { PendingButton } from "@/components/shared/pending-button";
import { NotFoundScreen } from "@/components/shared/not-found-screen";
import { TextField } from "@/components/shared/text-field";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { orderBranches } from "@/lib/branch-helpers";
import { useFocusAfterRender } from "@/lib/use-focus";
import { cn } from "@/lib/utils";
import type { Bill } from "@/lib/types/bills";
import type { BillListRow } from "@/lib/types/bills";
import type { Document } from "@/lib/types/documents";
import type { Currency } from "@/lib/types/financial-accounts";
import type { FinancialCategory } from "@/lib/types/financial-categories";
import { AskOwnerDialog } from "./ask-owner-dialog";
import { ASK_OWNER, CREATE_CATEGORY, CategoryPicker } from "./category-picker";
import { ConfidenceChip, type ChipState } from "./confidence-chip";
import { ChoiceField } from "./choice-field";
import { CreateCategoryDialog } from "./create-category-dialog";
import { answers, billDetails, billForm, billUpload, billsPage, fieldsHave, fill, labels } from "./content";
import { DocumentViewer } from "./document-viewer";
import { DuplicatePanel, sidesOf, type DuplicateChoice } from "./duplicate-panel";
import { InfoBanner } from "./info-banner";
import { WarningNotice } from "@/components/shared/warning-notice";
import { LineItems, totalsOfValues, type LineValues } from "./line-items";
import { PageHeader, type Crumb } from "./page-header";
import { billErrors, dueBeforeBill, reasonMessage, type BillValues, type FieldErrors, type Reason } from "./rules";
import { uploadAttachmentAction, createBillAction, listBillsAction, listFinancialCategoriesAction, updateBillAction } from "./actions";
import type { CreateBillRequest } from "@/lib/api/financial-records";
import { formatMoney } from "@/lib/money";
import { useFinanceCall } from "./use-finance-call";
import { useLeavePrompt } from "./use-leave-prompt";
import { useViewer } from "./use-viewer";

export type FormValues = BillValues;

export const blankValues = (branch_id: string): FormValues => ({
  supplier_name: "",
  bill_number: "",
  bill_date: "",
  due_date: "",
  branch_id,
  category_id: "",
  currency: "USD",
  tax_rate: "0",
  lines: [{ description: "", quantity: "1", unit_price: "" }],
});

const CURRENCIES: Currency[] = ["USD", "KHR"];
const sameValues = (a: FormValues, b: FormValues) => JSON.stringify(a) === JSON.stringify(b);

const toNumber = (text: string) => {
  const value = Number(text.trim());
  return Number.isFinite(value) ? value : 0;
};

export function bodyOf(values: FormValues, status: "DRAFT" | "OPEN"): CreateBillRequest {
  const totals = totalsOfValues(values.lines, values.tax_rate, values.currency);
  return {
    branch_id: values.branch_id || null,
    supplier_name: values.supplier_name.trim(),
    bill_number: values.bill_number.trim() || null,
    bill_date: values.bill_date,
    due_date: values.due_date,
    business_category_id: values.category_id || null,
    tax: totals.tax_amount,
    currency: values.currency,
    line_items: values.lines.map((line) => ({ description: line.description.trim(), quantity: toNumber(line.quantity), unit_price: toNumber(line.unit_price) })),
    confirm: status === "OPEN",
  };
}

export type ReadMeta = {
  document_id?: string;
  file_name: string;
  extraction: NonNullable<Document["extraction"]>;
  duplicate: Bill | null;
  onReplace: () => void;
};

export type CarriedFile = { file_name: string; content_type: string; size_bytes: number; file?: File; key?: string };

const ddmmyyyy = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;

export function BillForm({
  heading,
  intro,
  crumbs,
  cancelHref,
  initial,
  read,
  attachment,
  bill,
}: {
  heading: string;
  intro: string;
  crumbs: Crumb[];
  cancelHref: string;
  initial: FormValues;
  read?: ReadMeta;
  attachment?: CarriedFile | null;
  bill?: Bill;
}) {
  const router = useRouter();
  const viewer = useViewer(null);
  const call = useFinanceCall();
  const { root, focusNext } = useFocusAfterRender();
  const [values, setValues] = useState<FormValues>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [found, setFound] = useState<BillListRow | null>(null);
  const duplicate = read ? read.duplicate : found;
  const [choice, setChoice] = useState<DuplicateChoice>("mark");
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const check = (names: string[]) => setChecked((now) => new Set([...now, ...names]));
  // The Category picker's dialogs: Create category (T18) and Ask the Business Owner (T42)
  const [categoryDialog, setCategoryDialog] = useState<"create" | "ask" | null>(null);
  const [gone, setGone] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [expenseCategories, setExpenseCategories] = useState<FinancialCategory[]>([]);
  const [categoriesFailed, setCategoriesFailed] = useState(false);
  const [uploadedAttachment, setUploadedAttachment] = useState<string | null>(attachment?.key ?? null);
  const editing = bill !== undefined;
  const keepGoing = useRef(false);
  const dirty = !sameValues(values, initial);
  useLeavePrompt(dirty);

  useEffect(() => {
    let active = true;
    void listFinancialCategoriesAction({ type: "EXPENSE", status: "ACTIVE" }).then((result) => {
      if (!active) return;
      if (result.ok) {
        setExpenseCategories(result.data);
        setCategoriesFailed(false);
      } else {
        setCategoriesFailed(true);
      }
    }).catch(() => {
      if (active) setCategoriesFailed(true);
    });
    return () => { active = false; };
  }, []);

  const owner = !viewer.scope.locked;
  const branches = orderBranches(viewer.branches.filter((branch) => branch.is_active));
  const set = (patch: Partial<FormValues>, ...cleared: string[]) => {
    setValues((now) => ({ ...now, ...patch }));
    check(Object.keys(patch));
    if (cleared.length > 0 || Object.keys(patch).length > 0) {
      setErrors((now) => {
        const next = { ...now };
        for (const key of [...Object.keys(patch), ...cleared]) delete next[key];
        if ("bill_date" in patch) delete next.due_date;
        return next;
      });
    }
    setFound(null);
  };

  const message = (field: string, reason: Reason) =>
    reasonMessage(field, reason, {
      label: billForm.fieldNames[field as keyof typeof billForm.fieldNames] ?? field,
      choose: field === "branch_id" || field === "category_id" || field === "currency",
      bill_date: values.bill_date,
    });
  const errorOf = (field: string) => (errors[field] ? message(field, errors[field]) : undefined);
  const count = Object.keys(errors).length;

  const fail = (fields: FieldErrors) => {
    setErrors(fields);
    focusNext('[data-slot="alert"]');
  };

  const save = async (status: "DRAFT" | "OPEN") => {
    if (saving) return;
    const fields: FieldErrors = billErrors(values, status);
    if (status === "OPEN" && dueBeforeBill(values.bill_date, values.due_date) && !fields.due_date) fields.due_date = "BEFORE_BILL_DATE";
    if (Object.keys(fields).length > 0) return fail(fields);
    setErrors({});
    // Busy from the first request (the attachment upload), so a second click can't upload and save the bill twice
    setSaving(true);
    let attachmentKey = uploadedAttachment;
    if (!attachmentKey && attachment?.file) {
      const formData = new FormData();
      formData.append("file", attachment.file);
      const uploaded = await uploadAttachmentAction(formData);
      if (!uploaded.ok) {
        setSaving(false);
        setNotice(uploaded.message);
        return;
      }
      attachmentKey = uploaded.data.attachment;
      if (!attachmentKey) {
        setSaving(false);
        setNotice("The file service did not return an attachment key. The bill was not saved.");
        return;
      }
      setUploadedAttachment(attachmentKey);
    }
    const total = totalsOfValues(values.lines, values.tax_rate, values.currency);
    const body: CreateBillRequest = { ...bodyOf(values, status), line_items: values.lines.filter((line) => line.description.trim() !== "" || toNumber(line.unit_price) > 0).map((line) => ({ description: line.description.trim(), quantity: toNumber(line.quantity), unit_price: toNumber(line.unit_price) })), attachment: attachmentKey };
    setNotice(null);
    setSaving(true);
    try {
      if (status === "OPEN" && !editing && !keepGoing.current) {
        const duplicates = await listBillsAction({ search: values.supplier_name.trim(), size: 100 });
        if (!duplicates.ok) {
          setNotice(duplicates.message);
          return;
        }
        const match = duplicates.data.bills.find((row) => row.supplier_name.trim().toLowerCase() === values.supplier_name.trim().toLowerCase() && row.bill_number?.trim().toLowerCase() === values.bill_number.trim().toLowerCase() && row.total_amount === total.total_amount && row.currency === values.currency);
        if (match) {
          setFound(match);
          setChoice("mark");
          keepGoing.current = false;
          return;
        }
      }
      const result = bill
        ? await updateBillAction(bill.bill_id, body)
        : await createBillAction(body);
      if (result.ok) {
        router.push(`/financial-records/bills/${result.data.bill_id}`);
        return;
      }
      if (result.status === 404 && bill) {
        setGone(true);
        return;
      }
      if (result.data && typeof result.data === "object" && "fields" in result.data) {
        fail((result.data as { fields: FieldErrors }).fields);
      }
      setNotice(result.message);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : answers.saveFailedText);
    } finally {
      setSaving(false);
    }
  };

  const busy = saving || call.pending;
  const total = totalsOfValues(values.lines, values.tax_rate, values.currency).total_amount;
  const dupSides = duplicate
    ? sidesOf(
        duplicate,
        { supplier_name: values.supplier_name, bill_date: values.bill_date || null, total_amount: total, currency: values.currency, bill_number: values.bill_number },
        viewer.branches.find((branch) => branch.branch_id === duplicate.branch_id)?.branch_name ?? "",
        duplicate.status === "OPEN" ? "Open" : duplicate.status === "PAID" ? "Paid" : duplicate.status === "PARTIALLY_PAID" ? "Partially Paid" : "Cancelled",
        read ? read.file_name : billForm.typedIn,
      )
    : null;
  if (dupSides && read === undefined) dupSides.upload.heading = billUpload.thisBillHeading;
  const markingDuplicate = duplicate !== null && choice === "mark";

  const fieldsRead = read?.extraction.fields ?? {};
  const chipOf = (name: string): ChipState | null => {
    const f = fieldsRead[name];
    if (!f) return null;
    if (checked.has(name)) return { kind: "checked" };
    if (f.flag === "AMBIGUOUS_DATE") return { kind: "flag", confidence: null, date: true };
    if (f.flag === "LOW_CONFIDENCE") return { kind: "flag", confidence: f.confidence, date: false };
    return { kind: "confident", confidence: f.confidence };
  };
  const chip = (name: string) => {
    const state = chipOf(name);
    return state ? <ConfidenceChip state={state} /> : undefined;
  };
  const flagged = (name: string) => chipOf(name)?.kind === "flag";
  const reasonOf = (name: string): string | undefined => {
    if (!flagged(name)) return undefined;
    const f = fieldsRead[name];
    if (f.flag === "AMBIGUOUS_DATE") return fill(billUpload.checkDateText, { date: ddmmyyyy(String(values[name as "due_date"])) });
    return fill(billUpload.lowConfidence, { n: f.confidence });
  };
  const flaggedAtStart = Object.values(fieldsRead).filter((f) => f.flag !== null).length;
  const statedTotal = fieldsRead.total_amount?.value;
  const totalMismatch = read !== undefined && typeof statedTotal === "number" && statedTotal !== total && !checked.has("total_amount");
  const hintOf = (name: string) => {
    if (!read) return undefined;
    if (name === "currency") return fill(billUpload.currencyHint, { currency: values.currency });
    if (name === "category_id") return billUpload.categoryHint;
    if (name === "branch_id") return owner ? billUpload.readFromDocument : billUpload.branchHint;
    return undefined;
  };

  if (gone) return <NotFoundScreen title={billDetails.notFound} href="/financial-records/bills" linkLabel={billsPage.heading} />;
  const details = (
    <>
      <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
        <h2 className="text-base font-semibold">{billUpload.billDetails}</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <TextField
            name="supplier_name"
            label={billForm.supplier}
            compact
            aria-required="true"
            value={values.supplier_name}
            maxLength={100}
            error={errorOf("supplier_name")}
            labelAddon={chip("supplier_name")}
            tone={flagged("supplier_name") ? "warning" : undefined}
            hint={reasonOf("supplier_name")}
            onBlur={() => check(["supplier_name"])}
            onChange={(event) => set({ supplier_name: event.target.value })}
          />
          <TextField
            name="bill_number"
            label={billForm.billNumber}
            compact
            aria-required="true"
            value={values.bill_number}
            maxLength={50}
            error={errorOf("bill_number")}
            labelAddon={chip("bill_number")}
            tone={flagged("bill_number") ? "warning" : undefined}
            hint={reasonOf("bill_number")}
            onBlur={() => check(["bill_number"])}
            onChange={(event) => set({ bill_number: event.target.value })}
          />
          <TextField
            name="bill_date"
            label={billForm.billDate}
            type="date"
            compact
            aria-required="true"
            value={values.bill_date}
            error={errorOf("bill_date")}
            labelAddon={chip("bill_date")}
            tone={flagged("bill_date") ? "warning" : undefined}
            hint={reasonOf("bill_date")}
            onBlur={() => check(["bill_date"])}
            onChange={(event) => set({ bill_date: event.target.value })}
          />
          <TextField
            name="due_date"
            label={billForm.dueDate}
            type="date"
            compact
            aria-required="true"
            value={values.due_date}
            error={errorOf("due_date")}
            labelAddon={chip("due_date")}
            tone={flagged("due_date") ? "warning" : undefined}
            hint={reasonOf("due_date")}
            onBlur={() => check(["due_date"])}
            onChange={(event) => set({ due_date: event.target.value })}
          />
          {owner ? (
            <ChoiceField
              field="branch_id"
              label={billForm.branch}
              placeholder={billForm.chooseBranch}
              value={values.branch_id}
              options={branches.map((branch) => ({ value: branch.branch_id, label: branch.branch_name }))}
              error={errorOf("branch_id")}
              hint={hintOf("branch_id")}
              onChange={(branch_id) => set({ branch_id })}
            />
          ) : (
            <TextField
              name="branch_id"
              label={billForm.branch}
              compact
              aria-required="true"
              disabled
              value={viewer.ownBranch?.branch_name ?? ""}
              hint={billForm.branchLocked}
              onChange={() => undefined}
            />
          )}
          <CategoryPicker
            categories={expenseCategories}
            value={values.category_id}
            canCreate={viewer.canManageCategories}
            error={errorOf("category_id")}
            hint={hintOf("category_id")}
            onChange={(category_id) => set({ category_id })}
            onAction={(action) => setCategoryDialog(action === CREATE_CATEGORY ? "create" : action === ASK_OWNER ? "ask" : null)}
          />
          <ChoiceField
            field="currency"
            label={billForm.currency}
            placeholder={billForm.currency}
            value={values.currency}
            options={CURRENCIES.map((currency) => ({ value: currency, label: currency }))}
            error={errorOf("currency")}
            hint={hintOf("currency")}
            onChange={(currency) => set({ currency: currency as Currency })}
          />
          <TextField name="tax_rate" label={billForm.vatRate} compact inputMode="decimal" value={values.tax_rate} error={errorOf("tax_rate")} onChange={(event) => set({ tax_rate: event.target.value })} />
        </div>
      </section>

      <LineItems
        lines={values.lines}
        currency={values.currency}
        tax_rate={values.tax_rate}
        error={errorOf("lines")}
        pill={read ? billUpload.readFromDocumentPill : undefined}
        note={
          totalMismatch ? (
            <p data-slot="total-note" className="flex flex-wrap items-center gap-2 text-sm">
              <ConfidenceChip state={{ kind: "flag", confidence: null, date: false }} />
              {fill(billUpload.totalMismatch, { amount: formatMoney(total, values.currency) })}
            </p>
          ) : undefined
        }
        onChange={(lines: LineValues[]) => {
          set({ lines }, "lines");
          check(["total_amount"]);
        }}
      />
    </>
  );

  const actions = (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Link href={cancelHref} className={cn(buttonVariants({ variant: "outline" }), "mr-auto h-10 px-4")}>
        {labels.cancel}
      </Link>
      {markingDuplicate ? (
        <Button
          type="button"
          className="h-10 gap-2 px-4"
          onClick={() => setNotice("Marking a bill as a duplicate isn't available yet. No bill was saved.")}
        >
          <CheckIcon aria-hidden="true" />
          {billUpload.markDuplicate}
        </Button>
      ) : (
        <>
          {editing && bill.status !== "DRAFT" ? null : (
            <PendingButton type="button" variant="outline" compact pending={saving} disabled={busy || categoriesFailed} onClick={() => save("DRAFT")}>
              {editing ? billForm.keepAsDraft : billForm.saveDraft}
            </PendingButton>
          )}
          <PendingButton
            type="button"
            compact
            pending={saving}
            disabled={busy || categoriesFailed}
            onClick={() => {
              keepGoing.current = duplicate !== null && choice === "keep";
              save("OPEN");
            }}
          >
            <CheckIcon aria-hidden="true" />
            {billForm.saveBill}
          </PendingButton>
        </>
      )}
    </div>
  );

  return (
    <div ref={root} className="flex flex-col gap-6">
      <PageHeader
        crumbs={crumbs}
        title={heading}
        subtitle={intro}
        badge={read ? <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-accent-foreground">{billUpload.readFromDocumentPill}</span> : undefined}
      />
      {count > 0 ? (
        <Alert variant="destructive" data-tone="error" tabIndex={-1} className="border-destructive/40 bg-destructive/5 outline-none">
          <AlertTitle>{fill(count === 1 ? billForm.bannerOne : billForm.banner, { n: count })}</AlertTitle>
          <AlertDescription>{billForm.bannerText}</AlertDescription>
        </Alert>
      ) : null}
      {notice ? (
        <Alert variant="destructive" data-tone="error" tabIndex={-1} className="border-destructive/40 bg-destructive/5 outline-none">
          <AlertTitle>{notice}</AlertTitle>
        </Alert>
      ) : null}
      {categoriesFailed ? (
        <Alert variant="destructive" data-tone="error" role="alert">
          <AlertTitle>Expense categories could not be loaded.</AlertTitle>
          <AlertDescription>The categories couldn’t be loaded, so the bill can’t be saved yet. Reload this page and try again.</AlertDescription>
        </Alert>
      ) : null}
      {attachment ? (
        <p data-slot="attachment" className="text-sm text-muted-foreground">
          {`${billForm.attachment}: `}
          <span className="font-medium text-foreground wrap-anywhere">{attachment.file_name}</span>
        </p>
      ) : null}

      {read ? (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="flex flex-col gap-4">
            <DocumentViewer file_name={read.file_name} localFile={attachment?.file} lines={documentLines(read.extraction)} onReplace={read.onReplace} />
            {flaggedAtStart > 0 ? (
              <InfoBanner title={billUpload.checkTitle}>{fill(billUpload.checkText, { n: flaggedAtStart, m: Object.keys(fieldsRead).length, fields: fieldsHave(flaggedAtStart, Object.keys(fieldsRead).length) })}</InfoBanner>
            ) : null}
            {duplicate ? (
              <WarningNotice title={billUpload.duplicateTitle}>
                <p className="text-sm">{billUpload.duplicateText}</p>
              </WarningNotice>
            ) : (
              <InfoBanner tone="success" title={billUpload.noDuplicate.title}>
                {fill(billUpload.noDuplicate.text, { supplier: values.supplier_name, number: values.bill_number })}
              </InfoBanner>
            )}
          </div>
          <div className="flex flex-col gap-6">
            {details}
            {duplicate && dupSides ? <DuplicatePanel saved={dupSides.saved} upload={dupSides.upload} choice={choice} onChoice={setChoice} /> : null}
            {actions}
          </div>
        </div>
      ) : (
        <>
          {details}
          {duplicate && dupSides ? <DuplicatePanel saved={dupSides.saved} upload={dupSides.upload} choice={choice} onChoice={setChoice} /> : null}
          {actions}
        </>
      )}

      {categoryDialog === "ask" ? <AskOwnerDialog onClose={() => setCategoryDialog(null)} /> : null}
      <CreateCategoryDialog open={categoryDialog === "create"} mode="bill" onClose={() => setCategoryDialog(null)} onCreated={(category_id) => set({ category_id })} />
    </div>
  );
}

/** Render the fields returned by document extraction in the preview sheet. */
function documentLines(extraction: NonNullable<Document["extraction"]>): string[] {
  const text = (name: string) => String(extraction.fields[name]?.value ?? "");
  return [
    text("supplier_name").toUpperCase(),
    `TAX INVOICE No. ${text("bill_number")}`,
    `Date: ${text("bill_date")}   Due: ${text("due_date")}`,
    ...extraction.lines.map((line) => `${line.description}  ${line.quantity} × ${line.unit_price}  ${line.amount.toFixed(2)}`),
    `TOTAL ${text("currency")} ${text("total_amount")}`,
  ];
}

export function valuesFromRead(extraction: NonNullable<Document["extraction"]>, ownBranchId: string | null): FormValues {
  const text = (name: string) => {
    const value = extraction.fields[name]?.value;
    return value === null || value === undefined ? "" : String(value);
  };
  return {
    supplier_name: text("supplier_name"),
    bill_number: text("bill_number"),
    bill_date: text("bill_date"),
    due_date: text("due_date"),
    branch_id: ownBranchId ?? text("branch_id"),
    category_id: text("category_id"),
    currency: text("currency") === "KHR" ? "KHR" : "USD",
    tax_rate: String(extraction.tax_rate ?? extraction.fields.tax_rate?.value ?? 0),
    lines: extraction.lines.map((line) => ({ description: line.description, quantity: String(line.quantity), unit_price: String(line.unit_price) })),
  };
}

export function valuesFromBill(bill: Bill, lines: { description: string; quantity: number; unit_price: number }[]): FormValues {
  return {
    supplier_name: bill.supplier_name,
    bill_number: bill.bill_number ?? "",
    bill_date: bill.bill_date ?? "",
    due_date: bill.due_date ?? "",
    branch_id: bill.branch_id,
    category_id: bill.category_id ?? "",
    currency: bill.currency,
    tax_rate: String(bill.tax_rate),
    lines: lines.length > 0 ? lines.map((line) => ({ description: line.description, quantity: String(line.quantity), unit_price: String(line.unit_price) })) : [{ description: "", quantity: "1", unit_price: "" }],
  };
}
