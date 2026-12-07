"use client";

import { Form } from "@base-ui/react/form";
import { CheckIcon, CircleAlertIcon, MailIcon, MapPinIcon, PhoneIcon, UploadIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { PendingButton } from "@/components/shared/pending-button";
import { TextField } from "@/components/shared/text-field";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import type { BusinessSettings } from "@/lib/api/business";
import { focusFirstInvalid } from "@/lib/form-utils";
import { checkLogo } from "@/lib/logo-check";
import { updateBusinessAction } from "@/lib/session/actions";
import { FOCUS, useFocusAfterRender } from "@/lib/use-focus";
import { cacheLogoFile, LogoTile, resolveBusinessLogo } from "./business-view";
import { authMessages, businessEdit, businessView, toasts, words } from "./content";
import { FormNotice } from "./form-notice";
import { RateConfirmDialog } from "./rate-confirm-dialog";
import { businessNameError, emailError, exchangeRateValid, LIMITS } from "./rules";

type Values = { business_name: string; country: string; exchange_rate: string; address: string; phone_number: string; email: string };
type Errors = Partial<Record<keyof Values, string>>;

const start = (business: BusinessSettings): Values => ({
  business_name: business.business_name,
  country: business.country ?? "",
  exchange_rate: String(business.exchange_rate),
  address: business.address ?? "",
  phone_number: business.phone_number ?? "",
  email: business.email,
});

export function BusinessForm({
  business,
  onUpdated,
  onDone,
}: {
  business: BusinessSettings;
  onUpdated: (updated: BusinessSettings) => void;
  onDone: () => void;
}) {
  const router = useRouter();
  const [values, setValues] = useState<Values>(() => start(business));
  const [errors, setErrors] = useState<Errors>({});
  const [logo, setLogo] = useState<{ name: string; url: string; file: File } | null>(null);
  const [logoProblem, setLogoProblem] = useState<string | null>(null);
  const [serverProblem, setServerProblem] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const { root, focusNext } = useFocusAfterRender();
  const input = useRef<HTMLInputElement>(null);

  const initial = start(business);
  const dirty = logo !== null || (Object.keys(initial) as (keyof Values)[]).some((key) => values[key].trim() !== initial[key]);
  const set = (key: keyof Values) => (event: React.ChangeEvent<HTMLInputElement>) => {
    setValues((current) => ({ ...current, [key]: event.target.value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  function releaseLogo() {
    if (logo) URL.revokeObjectURL(logo.url);
  }

  async function pickLogo(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const result = await checkLogo(file);
    if (result === "empty") return;
    if (result !== "ok") {
      setLogoProblem(result === "LOGO_TOO_LARGE" ? authMessages.LOGO_TOO_LARGE : authMessages.INVALID_LOGO_FILE);
      return;
    }
    releaseLogo();
    setLogo({ name: file.name, url: URL.createObjectURL(file), file });
    setLogoProblem(null);
  }

  async function commit(form: HTMLFormElement | null) {
    setPending(true);
    setServerProblem(null);
    try {
      const formData = new FormData();
      formData.append(
        "data",
        JSON.stringify({
          business_name: values.business_name.trim(),
          email: values.email.trim(),
          phone_number: values.phone_number.trim() || undefined,
          address: values.address.trim() || undefined,
          country: values.country.trim() || undefined,
          exchange_rate: Number(values.exchange_rate.trim()),
        }),
      );
      if (logo) {
        formData.append("logo", logo.file);
      }

      const result = await updateBusinessAction(formData);
      if (!result.ok) {
        setConfirming(false);
        if (result.code === "BUSINESS_EMAIL_ALREADY_REGISTERED" || result.code === "EMAIL_ALREADY_REGISTERED") {
          const refused = { email: businessEdit.emailTaken };
          setErrors(refused);
          if (form) focusFirstInvalid(form, refused);
          return;
        }
        if (result.code === "LOGO_TOO_LARGE") {
          setLogoProblem(authMessages.LOGO_TOO_LARGE);
          return;
        }
        if (result.code === "INVALID_LOGO_FILE") {
          setLogoProblem(authMessages.INVALID_LOGO_FILE);
          return;
        }
        if (result.fields) {
          setErrors(result.fields);
          if (form) focusFirstInvalid(form, result.fields);
          return;
        }
        setServerProblem(authMessages.INTERNAL_ERROR);
        focusNext(FOCUS.alert);
        return;
      }

      if (logo) {
        await cacheLogoFile(result.data.logo, logo.file);
      }
      releaseLogo();
      setConfirming(false);
      onUpdated(result.data);
      router.refresh();
      notify({ title: toasts.businessSaved });
      onDone();
    } finally {
      setPending(false);
    }
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !dirty) return;
    const found: Errors = {
      business_name: businessNameError(values.business_name),
      exchange_rate: exchangeRateValid(values.exchange_rate) ? undefined : businessEdit.rateError,
      email: emailError(values.email),
    };
    setServerProblem(null);
    setErrors(found);
    if (found.business_name || found.exchange_rate || found.email) {
      focusFirstInvalid(event.currentTarget, found);
      return;
    }
    if (Number(values.exchange_rate.trim()) !== business.exchange_rate) {
      setConfirming(true);
      return;
    }
    void commit(event.currentTarget);
  }

  function cancel() {
    if (pending) return;
    releaseLogo();
    onDone();
  }

  const shownLogo = logo?.url ?? resolveBusinessLogo(business);

  return (
    <Form onSubmit={submit} className="flex flex-col gap-6">
      <div ref={root} className="flex flex-col gap-6">
        {serverProblem ? <FormNotice tone="error">{serverProblem}</FormNotice> : null}

        <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
          <h3 className="text-base font-semibold">{businessEdit.logo}</h3>
          <input ref={input} type="file" name="logo" accept="image/png,image/jpeg,image/webp" tabIndex={-1} aria-hidden="true" disabled={pending} onChange={pickLogo} className="sr-only" />
          <div className="flex flex-wrap items-center gap-4">
            <LogoTile name={values.business_name || business.business_name} logo={shownLogo} className="size-16 text-xl" />
            {shownLogo ? <span className="flex-1" /> : <p className="min-w-0 flex-1 text-sm text-muted-foreground">{businessEdit.noLogo}</p>}
            <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={() => input.current?.click()}>
              <UploadIcon aria-hidden="true" />
              {shownLogo ? businessEdit.replace : businessEdit.upload}
            </Button>
          </div>
          {logoProblem ? (
            <p role="alert" className="flex items-start gap-1.5 text-sm text-destructive">
              <CircleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {logoProblem}
            </p>
          ) : null}
        </section>

        <section className="flex flex-col gap-5 rounded-xl border bg-card p-5">
          <h3 className="text-base font-semibold">{businessEdit.details}</h3>
          <div className="grid gap-5 md:grid-cols-2">
            <TextField
              name="business_name"
              compact
              label={businessView.name}
              autoComplete="off"
              aria-required="true"
              className="md:col-span-2"
              maxLength={LIMITS.businessName}
              value={values.business_name}
              disabled={pending}
              error={errors.business_name}
              onChange={set("business_name")}
            />
            <TextField name="country" compact label={businessView.country} autoComplete="off" maxLength={LIMITS.country} value={values.country} error={errors.country} disabled={pending} onChange={set("country")} />
            <TextField
              name="exchange_rate"
              compact
              label={businessView.exchangeRate}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              aria-required="true"
              hint={businessEdit.rateHint}
              value={values.exchange_rate}
              disabled={pending}
              error={errors.exchange_rate}
              onChange={set("exchange_rate")}
            />
          </div>
        </section>

        <section className="flex flex-col gap-5 rounded-xl border bg-card p-5">
          <h3 className="text-base font-semibold">{businessEdit.contact}</h3>
          <div className="grid gap-5 md:grid-cols-2">
            <TextField name="address" compact icon={MapPinIcon} label={businessView.address} autoComplete="off" className="md:col-span-2" value={values.address} error={errors.address} disabled={pending} onChange={set("address")} />
            <TextField
              name="phone_number"
              compact
              icon={PhoneIcon}
              label={businessView.phone}
              autoComplete="off"
              maxLength={LIMITS.phoneNumber}
              value={values.phone_number}
              error={errors.phone_number}
              disabled={pending}
              onChange={set("phone_number")}
            />
            <TextField
              name="email"
              compact
              icon={MailIcon}
              label={businessView.email}
              type="text"
              inputMode="email"
              autoComplete="off"
              aria-required="true"
              maxLength={LIMITS.email}
              value={values.email}
              disabled={pending}
              error={errors.email}
              onChange={set("email")}
            />
          </div>
        </section>
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={cancel}>
          {words.cancel}
        </Button>
        <PendingButton compact pending={pending && !confirming} disabled={!dirty}>
          <CheckIcon aria-hidden="true" />
          {words.save}
        </PendingButton>
      </div>

      <RateConfirmDialog open={confirming} pending={pending} onCancel={() => setConfirming(false)} onConfirm={() => void commit(null)} />
    </Form>
  );
}
