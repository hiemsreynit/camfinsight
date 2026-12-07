"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckIcon, Trash2Icon } from "lucide-react";
import { PendingButton } from "@/components/shared/pending-button";
import { StatusBadge } from "@/components/shared/status-badge";
import { TextField } from "@/components/shared/text-field";
import { notify } from "@/components/shared/toaster";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { readProblems } from "@/lib/api/receipt-normalizers";
import { readSelection } from "@/lib/branch-selection";
import { FOCUS, useFocusAfterRender } from "@/lib/use-focus";
import { cn } from "@/lib/utils";
import type { Currency } from "@/lib/types/financial-accounts";
import type { ReceiptDetail } from "@/lib/types/receipts";
import { AccountPicker, accountLabel } from "./account-picker";
import { createReceiptAction, getReceiptDocumentUrlAction, markNotDuplicateAction, postReceiptAction, updateReceiptAction, type ActionResult } from "./actions";
import { ChoiceField } from "./choice-field";
import { answers, fill, labels, receiptForm, receiptMessages, receiptsPage, statusLabels } from "./content";
import { DiscardReceiptDialog } from "./discard-receipt-dialog";
import { DocumentViewer } from "./document-viewer";
import { PageHeader, type Crumb } from "./page-header";
import { ReceiptDuplicatePanel } from "./receipt-duplicate-panel";
import { ReceiptLines } from "./receipt-lines";
import { phnomPenhDay } from "@/lib/format";
import { useReceiptOptions } from "./receipt-options";
import { hasReadValues } from "./receipt-reading";
import { blankValues, formErrors, incompleteMessage, inputOf, isEmptyReceipt, sameValues, saveProblems, valuesOf, type FormErrors, type ReceiptValues } from "./receipt-values";
import { refusedField } from "./receipt-state";
import { RECEIPT_LIMITS, toneOf } from "./rules";
import { useLeavePrompt } from "./use-leave-prompt";
import { useViewer } from "./use-viewer";

// The form of a receipt that is not posted: typed in on /new, or reviewed on /[id] (a NEEDS_REVIEW or POSSIBLE_DUPLICATE
// receipt). Save for later keeps whatever is typed, complete or not; Save as expense saves, then posts. The server decides
// what is valid: a problem it answers with is put on the field it names, and the form stays as typed. Totals are typed;
// nothing is added up. Nothing is filtered here by role: the lists the pickers show come scoped from the server, and the
// branch follows the account (a business-wide account asks an Owner for one; a Manager's is their own).
type Props = { mode: "new" } | { mode: "review"; detail: ReceiptDetail; onChanged: (notice?: string) => void; onGone: () => void };

type Banner = { title: string; text?: string; lines: string[] };
type Busy = "later" | "expense" | "not-duplicate" | null;

const CURRENCIES: Currency[] = ["USD", "KHR"];
const NO_ERRORS: FormErrors = { fields: {}, other: [] };

const crumbsFor = (last: string): Crumb[] => [{ label: labels.financialRecords }, { label: receiptsPage.heading, href: "/financial-records/receipts" }, { label: last }];

export function ReceiptForm(props: Props) {
  const detail = props.mode === "review" ? props.detail : null;
  const router = useRouter();
  const viewer = useViewer(null);
  const { root, focusNext } = useFocusAfterRender();
  const owner = !viewer.scope.locked;
  const ownBranch = viewer.scope.branch_id ?? "";
  const [initial] = useState<ReceiptValues>(() => (detail ? valuesOf(detail) : blankValues(owner ? (readSelection().branch_id ?? "") : ownBranch)));
  const [values, setValues] = useState<ReceiptValues>(initial);
  const [errors, setErrors] = useState<FormErrors>(NO_ERRORS);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [discarding, setDiscarding] = useState(false);
  const options = useReceiptOptions({ category_id: detail?.business_category_id ?? null, category_name: detail?.category_name ?? null, account_id: detail?.financial_account_id ?? null, account_name: detail?.account_name ?? null, currency: detail?.original_currency ?? null, branch_id: detail?.branch_id ?? null });
  const dirty = !sameValues(values, initial);
  // What the AI read can be wrong without any error: point at a date that hasn't happened and at figures that don't add up
  const [today] = useState(() => phnomPenhDay(Date.now()));
  const dateLooksOff = values.receipt_date.trim() > today;
  const totalsLookOff = (() => {
    const total = Number(values.original_amount);
    const subtotal = Number(values.subtotal);
    if (values.original_amount.trim() === "" || values.subtotal.trim() === "" || Number.isNaN(total) || Number.isNaN(subtotal)) return false;
    if (values.tax_amount.trim() === "" && values.tax_rate.trim() !== "") return false;
    const tax = values.tax_amount.trim() === "" ? 0 : Number(values.tax_amount);
    return !Number.isNaN(tax) && Math.abs(subtotal + tax - total) > 0.011;
  })();
  useLeavePrompt(dirty);

  const possibleDuplicate = detail?.status === "POSSIBLE_DUPLICATE";
  const account = options.accounts.find((row) => row.financial_account_id === values.financial_account_id);
  const branches = viewer.branches.filter((branch) => branch.is_active);
  const branchName = (id: string | null | undefined) => viewer.branches.find((branch) => branch.branch_id === id)?.branch_name ?? "";
  // A manager's branch is always their own: its name comes from their user, or from the receipt (the API sends it to both roles)
  const ownBranchName = viewer.ownBranch?.branch_name ?? detail?.branch_name ?? "";
  // Only a photo can be "read": a PDF is saved unread by design, so it never shows the card (and its fields are typed in)
  const unreadable = detail !== null && detail.document !== null && detail.document.content_type.startsWith("image/") && !hasReadValues(detail.extraction);
  const failed = (field: string) => errors.fields[field];

  const set = (patch: Partial<ReceiptValues>) => {
    setValues((now) => ({ ...now, ...patch }));
    setErrors((now) => {
      const fields = { ...now.fields };
      for (const key of Object.keys(patch)) {
        delete fields[key];
        if (key === "financial_account_id") delete fields.branch_id;
        if (key === "lines") for (const name of Object.keys(fields)) if (name === "lines" || name.startsWith("line.")) delete fields[name];
      }
      return { ...now, fields };
    });
  };

  const show = (next: Banner, found: FormErrors = NO_ERRORS) => {
    setBanner(next);
    setErrors(found);
    focusNext(FOCUS.alert);
  };

  /** Where the problems of a save go */
  const saveFailed = (result: Extract<ActionResult<unknown>, { ok: false }>, sent: ReceiptValues) => {
    if (result.status === 404 && props.mode === "review") return props.onGone();
    // Posted or reversed meanwhile (M09): the server's text as an alert, and the receipt reads again, read-only
    if (result.code === "RECEIPT_NOT_EDITABLE" && props.mode === "review") return props.onChanged(result.message);
    const found = formErrors(readProblems(result.data), sent);
    if (result.code === "BRANCH_ACCESS_DENIED") found.fields[result.message === receiptMessages.accountBranch ? "financial_account_id" : "branch_id"] = result.message;
    // A turned-off branch (M31 for an owner, M32 for a manager): the server's text, on the branch field, or on "Paid from" when the account gave the branch
    const refused = refusedField(result.code, { branchFromAccount: owner && account !== undefined && !account.is_business_wide });
    if (refused) found.fields[refused] = result.message;
    show({ title: receiptForm.saveFailed, text: result.message || undefined, lines: found.other }, found);
  };

  /** Where the problems of a post go: the field the problem is about, and a banner */
  const postFailed = (result: Extract<ActionResult<unknown>, { ok: false }>, sent: ReceiptValues) => {
    if (result.status === 404 && props.mode === "review") return props.onGone();
    if ((result.code === "RECEIPT_POSSIBLE_DUPLICATE" || result.code === "RECEIPT_NOT_EDITABLE") && props.mode === "review") return props.onChanged(result.message);
    if (result.code === "RECEIPT_INCOMPLETE") {
      const found = formErrors(readProblems(result.data), sent, incompleteMessage);
      const n = Object.keys(found.fields).length + found.other.length;
      return show({ title: fill(n === 1 ? receiptMessages.fixOne : receiptMessages.fix, { n }), text: receiptMessages.fixText, lines: found.other }, found);
    }
    const fields: Record<string, string> = {};
    if (result.code === "RECEIPT_DATE_IN_FUTURE") fields.receipt_date = result.message;
    if (result.code === "ACCOUNT_INACTIVE" || result.code === "ACCOUNT_CURRENCY_MISMATCH" || result.code === "BRANCH_ACCESS_DENIED") fields.financial_account_id = result.message;
    if (result.code === "CATEGORY_INACTIVE" || result.code === "CATEGORY_TYPE_MISMATCH") fields.business_category_id = result.message;
    show({ title: receiptForm.postRefused, text: result.message || undefined, lines: [] }, { fields, other: [] });
  };

  const submit = async (kind: "later" | "expense") => {
    if (busy !== null) return;
    const found = saveProblems(values);
    if (found.length > 0) return show({ title: receiptForm.saveFailed, text: found[0].message, lines: [] }, formErrors(found, values));
    // A typed-in receipt (no photo or PDF behind it) may be partial, but not empty: a draft would have nothing to come
    // back to, and posting would first save an empty receipt that the post then refuses
    if ((props.mode === "new" || detail?.document === null) && isEmptyReceipt(values)) {
      return show({ title: receiptForm.saveFailed, text: receiptForm.emptyDraft, lines: [] }, { fields: { vendor_name: receiptForm.emptyDraftField }, other: [] });
    }
    setBusy(kind);
    setBanner(null);
    setErrors(NO_ERRORS);
    const input = inputOf(values);
    try {
      if (props.mode === "review" && detail) {
        const saved = await updateReceiptAction(detail.receipt_id, input);
        if (!saved.ok) return saveFailed(saved, values);
        if (kind === "later") {
          notify({ title: saved.message ?? receiptMessages.saved });
          return props.onChanged();
        }
        const posted = await postReceiptAction(detail.receipt_id);
        if (!posted.ok) return postFailed(posted, values);
        notify({ title: posted.message ?? fill(receiptMessages.posted, { receipt: posted.data.receipt_code, transaction: posted.data.transaction_id ?? "" }) });
        return props.onChanged();
      }
      const created = await createReceiptAction(input);
      if (!created.ok) return saveFailed(created, values);
      const to = `/financial-records/receipts/${created.data.receipt_id}`;
      if (kind === "later") {
        notify({ title: created.message ?? receiptMessages.saved });
        return router.push(to);
      }
      // Saved as a receipt; if the post is refused the page of the receipt opens with the reason, there to be fixed
      const posted = await postReceiptAction(created.data.receipt_id);
      if (posted.ok) notify({ title: posted.message ?? fill(receiptMessages.posted, { receipt: posted.data.receipt_code, transaction: posted.data.transaction_id ?? "" }) });
      else notify({ title: receiptForm.postRefused, text: posted.message, tone: "error" });
      return router.push(to);
    } catch {
      show({ title: receiptForm.saveFailed, text: answers.loadFailedText, lines: [] });
    } finally {
      setBusy(null);
    }
  };

  const notDuplicate = async () => {
    if (!detail || props.mode !== "review" || busy !== null) return;
    setBusy("not-duplicate");
    setBanner(null);
    try {
      const result = await markNotDuplicateAction(detail.receipt_id);
      if (result.ok) {
        notify({ title: result.message ?? receiptMessages.markedNotDuplicate });
        return props.onChanged();
      }
      if (result.status === 404) return props.onGone();
      // Not (or no longer) a possible duplicate (M12), or posted meanwhile (M09): the server's text as an alert, then the receipt reads again
      if (result.code === "RECEIPT_NOT_DUPLICATE" || result.code === "RECEIPT_NOT_EDITABLE") return props.onChanged(result.message);
      show({ title: receiptForm.saveFailed, text: result.message || undefined, lines: [] });
    } catch {
      show({ title: receiptForm.saveFailed, text: answers.loadFailedText, lines: [] });
    } finally {
      setBusy(null);
    }
  };

  const loadDocumentUrl = async () => {
    if (!detail) return null;
    const result = await getReceiptDocumentUrlAction(detail.receipt_id);
    return result.ok ? result.data.url : null;
  };

  const branchField = (() => {
    if (!owner) return { kind: "fixed" as const, name: ownBranchName };
    const fixed = account && !account.is_business_wide ? (account.branch_id ?? "") : null;
    if (fixed !== null) return { kind: "fixed" as const, name: branchName(fixed) };
    if (account) return { kind: "pick" as const };
    return { kind: "fixed" as const, name: branchName(values.branch_id) };
  })();

  const review = props.mode === "review";
  const statusBadge = detail ? <StatusBadge tone={toneOf(detail.status)}>{statusLabels[detail.status]}</StatusBadge> : undefined;
  const pending = busy !== null;

  const fieldsCard = (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
      <h2 className="text-base font-semibold">{receiptForm.details}</h2>
      <div className="grid gap-4 md:grid-cols-2">
        <TextField name="vendor_name" label={receiptForm.vendor} compact aria-required="true" value={values.vendor_name} maxLength={100} placeholder={unreadable ? receiptForm.vendorPlaceholder : undefined} error={failed("vendor_name")} onChange={(event) => set({ vendor_name: event.target.value })} />
        <TextField name="receipt_number" label={receiptForm.receiptNumber} compact value={values.receipt_number} maxLength={50} placeholder={unreadable ? receiptForm.numberPlaceholder : undefined} error={failed("receipt_number")} onChange={(event) => set({ receipt_number: event.target.value })} />
        <TextField name="receipt_date" label={receiptForm.receiptDate} type="date" min={RECEIPT_LIMITS.earliestDate} compact aria-required="true" value={values.receipt_date} error={failed("receipt_date")} hint={dateLooksOff ? receiptForm.dateInFuture : undefined} onChange={(event) => set({ receipt_date: event.target.value })} />
        <ChoiceField
          field="business_category_id"
          label={receiptForm.category}
          placeholder={receiptForm.chooseCategory}
          value={values.business_category_id}
          options={[...options.categories].sort((a, b) => a.category_name.toLowerCase().localeCompare(b.category_name.toLowerCase())).map((category) => ({ value: category.category_id, label: category.category_name, detail: category.is_active ? undefined : receiptForm.categoryInactive, disabled: !category.is_active }))}
          error={failed("business_category_id")}
          onChange={(business_category_id) => set({ business_category_id })}
        />
        <div className="md:col-span-2">
          <AccountPicker
            accounts={options.accounts}
            branches={viewer.branches}
            value={values.financial_account_id}
            label={receiptForm.paidFrom}
            placeholder={receiptForm.choosePlaceholder}
            error={failed("financial_account_id")}
            hint={account?.is_business_wide ? receiptForm.shared : owner ? receiptForm.paidFromHelp.hint : fill(receiptForm.paidFromHelp.text, { branch: ownBranchName })}
            onChange={(financial_account_id) => {
              const picked = options.accounts.find((row) => row.financial_account_id === financial_account_id);
              // The account's branch wins; a business-wide account leaves an Owner to pick one (their own picked branch stays), a Manager keeps theirs
              set({ financial_account_id, branch_id: picked && !picked.is_business_wide ? (picked.branch_id ?? "") : owner ? initial.branch_id : ownBranch });
            }}
          />
        </div>
        {branchField.kind === "pick" ? (
          <ChoiceField field="branch_id" label={receiptForm.branch} placeholder={receiptForm.pickBranch.title} value={values.branch_id} options={branches.map((branch) => ({ value: branch.branch_id, label: branch.branch_name }))} error={failed("branch_id")} hint={fill(receiptForm.pickBranch.text, { account: account ? accountLabel(account) : "" })} onChange={(branch_id) => set({ branch_id })} />
        ) : (
          <TextField name="branch_id" label={receiptForm.branch} compact aria-required="true" disabled value={branchField.name} placeholder={receiptForm.branchFromAccount.title} hint={account ? receiptForm.branchFromAccount.filled : receiptForm.branchFromAccount.text} error={failed("branch_id")} onChange={() => undefined} />
        )}
        <ChoiceField field="original_currency" label={receiptForm.currency} placeholder={receiptForm.chooseCurrency} value={values.original_currency} options={CURRENCIES.map((currency) => ({ value: currency, label: currency }))} error={failed("original_currency")} onChange={(currency) => set({ original_currency: currency as Currency })} />
        <TextField name="original_amount" label={receiptForm.total} compact aria-required="true" inputMode="decimal" value={values.original_amount} error={failed("original_amount")} hint={totalsLookOff ? receiptForm.totalsDiffer : receiptForm.totalsHint} onChange={(event) => set({ original_amount: event.target.value })} />
        <TextField name="subtotal" label={receiptForm.subtotal} compact inputMode="decimal" value={values.subtotal} error={failed("subtotal")} hint={totalsLookOff ? receiptForm.totalsDiffer : undefined} onChange={(event) => set({ subtotal: event.target.value })} />
        <TextField name="tax_amount" label={receiptForm.taxAmount} compact inputMode="decimal" value={values.tax_amount} error={failed("tax_amount")} onChange={(event) => set({ tax_amount: event.target.value })} />
        <TextField name="tax_rate" label={receiptForm.taxRate} compact inputMode="decimal" value={values.tax_rate} error={failed("tax_rate")} onChange={(event) => set({ tax_rate: event.target.value })} />
      </div>
    </section>
  );
  const body = (
    <>
      {fieldsCard}
      <ReceiptLines lines={values.lines} errors={errors.fields} onChange={(lines) => set({ lines })} />
    </>
  );

  return (
    <div ref={root} className="flex flex-col gap-6">
      <PageHeader crumbs={crumbsFor(detail ? detail.receipt_code : receiptForm.newCrumb)} title={review ? receiptForm.heading : receiptForm.newHeading} subtitle={review ? receiptForm.reviewIntro : receiptForm.newIntro} badge={statusBadge} />
      {banner ? (
        <Alert variant="destructive" data-tone="error" tabIndex={-1} className="border-destructive/40 bg-destructive/5 outline-none">
          <AlertTitle>{banner.title}</AlertTitle>
          <AlertDescription>
            {banner.text ? <p>{banner.text}</p> : null}
            {banner.lines.length > 0 ? (
              <ul className="mt-1 list-disc pl-5">
                {banner.lines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}
      {options.state === "error" ? (
        <Alert variant="destructive" data-tone="error" className="border-destructive/40 bg-destructive/5">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>{receiptForm.optionsFailed}</span>
            <Button type="button" variant="outline" className="h-10 px-4" onClick={options.reload}>
              {labels.tryAgain}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      {unreadable ? (
        <Alert variant="destructive" data-tone="error" className="border-destructive/40 bg-destructive/5">
          <AlertTitle>{receiptForm.unreadableCard.title}</AlertTitle>
          <AlertDescription>{receiptForm.unreadableCard.text}</AlertDescription>
        </Alert>
      ) : null}
      {detail && possibleDuplicate ? <ReceiptDuplicatePanel detail={detail} pending={busy === "not-duplicate" ? "not-duplicate" : discarding ? "discard" : null} onNotDuplicate={() => void notDuplicate()} onDiscard={() => setDiscarding(true)} /> : null}

      {detail?.document ? (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <DocumentViewer file_name={detail.document.file_name} loadUrl={loadDocumentUrl} lines={[detail.document.file_name]} />
          <div className="flex flex-col gap-6">{body}</div>
        </div>
      ) : (
        body
      )}

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-end gap-2">
          {review ? (
            <Button type="button" variant="ghost" className="mr-auto h-10 gap-2 px-3 text-destructive" disabled={pending} onClick={() => setDiscarding(true)}>
              <Trash2Icon aria-hidden="true" />
              {receiptForm.discard}
            </Button>
          ) : (
            <Link href="/financial-records/receipts" className={cn(buttonVariants({ variant: "outline" }), "mr-auto h-10 px-4")}>
              {labels.cancel}
            </Link>
          )}
          <PendingButton type="button" compact variant="outline" pending={busy === "later"} disabled={pending && busy !== "later"} onClick={() => void submit("later")}>
            {receiptForm.saveLater}
          </PendingButton>
          <PendingButton type="button" compact pending={busy === "expense"} disabled={possibleDuplicate || (pending && busy !== "expense")} onClick={() => void submit("expense")}>
            <CheckIcon aria-hidden="true" />
            {receiptForm.saveExpense}
          </PendingButton>
        </div>
        {possibleDuplicate ? <p className="text-right text-sm text-muted-foreground">{receiptMessages.possibleDuplicate}</p> : null}
      </div>

      {discarding && detail && props.mode === "review" ? (
        <DiscardReceiptDialog
          receipt={detail}
          fromDuplicate={possibleDuplicate}
          onClose={() => setDiscarding(false)}
          onDiscarded={(message) => {
            notify({ title: message });
            router.push("/financial-records/receipts");
          }}
          onGone={props.onGone}
          onStale={props.onChanged}
        />
      ) : null}
    </div>
  );
}
