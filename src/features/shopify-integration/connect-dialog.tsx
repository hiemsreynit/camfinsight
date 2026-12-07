"use client";

import { Field } from "@base-ui/react/field";
import { Form } from "@base-ui/react/form";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { RequiredMark, TextField } from "@/components/shared/text-field";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { orderBranches } from "@/lib/branch-helpers";
import { FOCUS } from "@/lib/use-focus";
import { connectForm, labels } from "./content";
import { connectStoreAction } from "./actions";
import { useIntegrationRows, useStoreBranches } from "./integration-rows-provider";
import { Notice } from "./notice";
import { ProviderLogo } from "./provider-logo";
import { SHOP_DOMAIN_MAX, branchError, normalizeDomain, shopDomainError } from "./rules";

export type ConnectState = { key: number; shop_domain: string; branch_id: string; opener: HTMLElement | null } | null;

const FORM_ID = "connect-form";
const SUBMIT_ID = "connect-submit";

export function ConnectDialog({ state, onClose }: { state: ConnectState; onClose: () => void }) {
  // The dialog stays mounted with what it last showed, so base-ui can return focus as it closes
  const [last, setLast] = useState(state);
  if (state && state !== last) setLast(state);
  const shown = state ?? last;
  if (!shown) return null;
  // Keyed by the request, so each open starts from that request's own values
  return <Body key={shown.key} open={state !== null} shown={shown} onClose={onClose} />;
}

function Body({ open, shown, onClose }: { open: boolean; shown: NonNullable<ConnectState>; onClose: () => void }) {
  const { backend } = useIntegrationRows();
  const allBranches = useStoreBranches();
  const [calling, setCalling] = useState(false);
  const pending = calling;
  const root = useRef<HTMLDivElement>(null);
  const landed = useRef<string | null>(null);
  const [shopDomain, setShopDomain] = useState(shown.shop_domain);
  const [branchId, setBranchId] = useState(shown.branch_id);
  const [errors, setErrors] = useState<{ shop_domain?: string; branch_id?: string }>({});
  const [notice, setNotice] = useState<string | null>(null);
  // Counts the refusals, so each one moves focus to its notice once it is on screen
  const [refusals, setRefusals] = useState(0);

  const branches = useMemo(() => orderBranches(allBranches.filter((branch) => branch.is_active)), [allBranches]);
  const options = useMemo(() => branches.map((branch) => ({ value: branch.branch_id, label: branch.branch_name })), [branches]);

  const prefilled = shown.shop_domain !== "";

  useEffect(() => {
    if (refusals > 0) root.current?.querySelector<HTMLElement>(FOCUS.alert)?.focus();
  }, [refusals]);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const next = {
      shop_domain: shopDomainError(shopDomain),
      branch_id: branchError(branchId, branches.map((branch) => branch.branch_id)),
    };
    setNotice(null);
    setErrors(next);
    if (next.shop_domain) {
      form.querySelector<HTMLElement>('input[name="shop_domain"]')?.focus();
      return;
    }
    if (next.branch_id) {
      form.querySelector<HTMLElement>('[data-field="branch_id"]')?.focus();
      return;
    }
    const domain = normalizeDomain(shopDomain);
    setCalling(true);
    void connectStoreAction(domain, branchId).then((answer) => {
      if (answer.ok) {
        window.location.assign(answer.data.authorize_url);
        return;
      }
      setCalling(false);
      if (answer.code === "VALIDATION_FAILED" && answer.data) {
        setErrors(answer.data as { shop_domain?: string; branch_id?: string });
        return;
      }
      setNotice(answer.message);
      setRefusals((count) => count + 1);
    });
  }

  return (
    <AppDialog
      logo={<ProviderLogo provider="shopify" name={labels.shopify} className="h-8" />}
      closeLabel={labels.close}
      open={open}
      onOpenChange={(next) => !next && onClose()}
      pending={pending}
      className="sm:max-w-lg"
      initialFocus={() => {
        // A card's Connect: the first field still to fill, or Connect itself when both are set
        if (prefilled) {
          return (shown.branch_id === "" ? root.current?.querySelector<HTMLElement>('[data-field="branch_id"]') : document.getElementById(SUBMIT_ID)) ?? true;
        }
        return root.current?.querySelector<HTMLElement>('input[name="shop_domain"]') ?? true;
      }}
      finalFocus={() => {
        // After a success: the store's own heading; otherwise the control that opened the dialog
        const visible = (element: HTMLElement | undefined | null) => (element && element.isConnected && element.offsetParent !== null ? element : null);
        if (landed.current) {
          const heading = Array.from(document.querySelectorAll<HTMLElement>(`[data-row="${landed.current}"] h3`)).find((candidate) => candidate.offsetParent !== null);
          if (heading) return heading;
        }
        return visible(shown.opener) ?? true;
      }}
      title={connectForm.heading}
      description={
        <>
          <span>{connectForm.note}</span>
          <span data-slot="connect-import-note" className="mt-2 block">
            {connectForm.importNote}
          </span>
          {backend ? (
            <span data-slot="connect-customer-note" className="mt-2 block">
              {connectForm.customerNote}
            </span>
          ) : null}
        </>
      }
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {labels.cancel}
          </Button>
          <PendingButton id={SUBMIT_ID} form={FORM_ID} compact pending={pending}>
            {connectForm.connect}
          </PendingButton>
        </>
      }
    >
      <div ref={root} data-slot="connect-form" className="flex flex-col gap-4">
        {notice ? <Notice>{notice}</Notice> : null}
        <Form id={FORM_ID} onSubmit={submit} className="flex flex-col gap-4">
          <TextField
            name="shop_domain"
            compact
            label={connectForm.shopDomain}
            placeholder={connectForm.shopDomainPlaceholder}
            maxLength={SHOP_DOMAIN_MAX}
            aria-required="true"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            inputMode="url"
            value={shopDomain}
            disabled={pending}
            error={errors.shop_domain}
            onChange={(event) => {
              setShopDomain(event.target.value);
              setErrors((current) => ({ ...current, shop_domain: undefined }));
              setNotice(null);
            }}
          />
          <Field.Root name="branch_id" disabled={pending} className="flex min-w-0 flex-col items-stretch gap-1.5">
            <div className="flex items-baseline gap-2">
              <Field.Label className="text-sm font-medium">{connectForm.branch}</Field.Label>
              <RequiredMark />
            </div>
            <Select
              value={branchId === "" ? null : branchId}
              items={options}
              onValueChange={(next) => {
                setBranchId(String(next ?? ""));
                setErrors((current) => ({ ...current, branch_id: undefined }));
                setNotice(null);
              }}
            >
              <SelectTrigger data-size="field" data-field="branch_id" className="h-10 w-full" aria-invalid={errors.branch_id ? true : undefined} aria-required="true">
                <SelectValue placeholder={connectForm.branchPlaceholder} />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                {options.map((option) => (
                  <SelectItem key={option.value} value={option.value} className="min-h-10">
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.branch_id ? <p className="text-sm text-destructive">{errors.branch_id}</p> : null}
          </Field.Root>
        </Form>
      </div>
    </AppDialog>
  );
}
