"use client";

import { Form } from "@base-ui/react/form";
import { ArrowLeftIcon, ArrowRightIcon, GlobeIcon, MailIcon, MapPinIcon, PhoneIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { AuthCard } from "./auth-shell";
import { businessSetup, fill, labels, message, serverMessages, type MessageCode } from "./content";
import { FormAlert } from "./form-alert";
import { headingClass } from "./form-utils";
import { focusFirstInvalid } from "@/lib/form-utils";
import { LogoPicker, type Logo } from "@/components/shared/logo-picker";
import { PendingButton } from "@/components/shared/pending-button";
import { emailError, LIMITS, textError } from "./rules";
import { TextField } from "@/components/shared/text-field";
import { cacheLogoFile } from "@/features/profile-and-business/business-view";
import { FOCUS, useFocusAfterRender } from "@/lib/use-focus";
import { businessSetupAction } from "@/lib/session/actions";
import { exchangeRateValid } from "@/features/profile-and-business/rules";
import { setFlashToast } from "@/lib/flash-toast";
import { freshPage } from "@/lib/session/fresh-page";

type Values = {
  business_name: string;
  email: string;
  phone_number: string;
  country: string;
  exchange_rate: string;
  address: string;
  "branch.branch_name": string;
  "branch.address": string;
  "branch.contact_information": string;
};
type Errors = Partial<Record<keyof Values, string>>;

/** Back, Continue and Go to dashboard: one height and one minimum width, so the buttons line up in both steps */
const actionClass = "h-10 w-full min-w-44 px-5 text-sm sm:w-auto";

const step1Fields = ["business_name", "email", "phone_number", "country", "exchange_rate", "address"] as const;

export function BusinessSetupForm({ prefilledEmail = "" }: { prefilledEmail?: string }) {
  const [step, setStep] = useState<1 | 2>(1);
  const [values, setValues] = useState<Values>(() => ({
    business_name: "",
    email: prefilledEmail,
    phone_number: "",
    country: "Cambodia",
    exchange_rate: "",
    address: "",
    "branch.branch_name": "Main Branch",
    "branch.address": "",
    "branch.contact_information": "",
  }));
  const [errors, setErrors] = useState<Errors>({});
  const [logo, setLogo] = useState<Logo | null>(null);
  const [logoError, setLogoError] = useState<MessageCode | undefined>();
  const [refusal, setRefusal] = useState<MessageCode | null>(null);
  const [pending, setPending] = useState(false);
  const { root, focusNext } = useFocusAfterRender();

  const latestLogo = useRef<Logo | null>(null);
  useEffect(() => {
    latestLogo.current = logo;
  }, [logo]);
  useEffect(
    () => () => {
      if (latestLogo.current) URL.revokeObjectURL(latestLogo.current.url);
    },
    [],
  );

  const set = (name: keyof Values) => (event: React.ChangeEvent<HTMLInputElement>) => {
    setValues((current) => ({ ...current, [name]: event.target.value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
  };

  function goTo(next: 1 | 2) {
    setStep(next);
    setRefusal(null);
    focusNext(FOCUS.heading);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;

    if (step === 1) {
      const next: Errors = {
        business_name: textError(values.business_name, LIMITS.businessName),
        email: emailError(values.email),
        phone_number: textError(values.phone_number, LIMITS.phoneNumber, false),
        country: textError(values.country, LIMITS.country, false),
        exchange_rate: exchangeRateValid(values.exchange_rate) ? undefined : businessSetup.rateError,
      };
      setErrors(next);
      if (step1Fields.some((name) => next[name])) {
        focusFirstInvalid(form, next);
        return;
      }
      goTo(2);
      return;
    }

    const next: Errors = { "branch.branch_name": textError(values["branch.branch_name"], LIMITS.branchName) };
    setRefusal(null);
    setErrors(next);
    if (next["branch.branch_name"]) {
      focusFirstInvalid(form, next);
      return;
    }

    setPending(true);
    const setupData = {
      business_name: values.business_name.trim(),
      email: values.email.trim(),
      phone_number: values.phone_number.trim() || undefined,
      country: values.country.trim() || undefined,
      address: values.address.trim() || undefined,
      exchange_rate: Number(values.exchange_rate.trim()),
      branch: {
        branch_name: values["branch.branch_name"].trim(),
        address: values["branch.address"].trim() || undefined,
        contact_information: values["branch.contact_information"].trim() || undefined,
      },
    };
    const formData = new FormData();
    formData.append("data", JSON.stringify(setupData));
    if (logo?.file) {
      formData.append("logo", logo.file);
    }
    const answer = await businessSetupAction(formData);
    flushSync(() => setPending(false));
    if (answer.ok) {
      if (logo?.file) {
        const logoKey = answer.data.business?.logo ?? answer.data.logo;
        await cacheLogoFile(logoKey, logo.file);
      }
      // The dashboard is a full page load: leave the toast for it to show
      setFlashToast({ title: businessSetup.createdTitle, text: fill(businessSetup.createdText, { business_name: setupData.business_name, branch_name: setupData.branch.branch_name }) });
      freshPage("/dashboard");
      return;
    }
    if (answer.code === "BUSINESS_EMAIL_ALREADY_REGISTERED") {
      setErrors({ email: message("BUSINESS_EMAIL_ALREADY_REGISTERED").title });
      setStep(1);
      focusNext('input[name="email"]');
      return;
    }
    if (answer.fields) {
      const fields = answer.fields as Errors;
      setErrors(fields);
      // A refused step-1 field is not on screen in step 2: go back to it
      const first = step1Fields.find((name) => fields[name]) ?? (Object.keys(fields) as (keyof Errors)[]).find((name) => fields[name]);
      if (first && step1Fields.some((name) => name === first)) setStep(1);
      if (first) focusNext(`[name="${first}"]`);
      return;
    }
    setRefusal(answer.code in serverMessages ? (answer.code as MessageCode) : "INTERNAL_ERROR");
    focusNext(FOCUS.alert);
  }

  const refused = refusal ? message(refusal) : null;

  return (
    <div ref={root}>
      <div className="text-center">
        <p className="text-sm font-medium text-muted-foreground">{fill(businessSetup.step, { n: step })}</p>
        <h1 tabIndex={-1} className={cn(headingClass, "mt-1 text-2xl outline-none")}>
          {step === 1 ? businessSetup.heading : businessSetup.branchHeading}
        </h1>
        {step === 1 ? <p className="mt-1 text-sm text-muted-foreground">{businessSetup.subheading}</p> : null}
      </div>

      {refused ? <FormAlert tone="error" title={refused.title} body={refused.body} className="mt-6" /> : null}

      <Form onSubmit={submit} className="mt-5">
        <AuthCard className="grid gap-x-4 gap-y-3 p-4 sm:grid-cols-2 sm:p-5">
          {step === 1 ? (
            <>
              <TextField
                name="business_name"
                compact
                placeholder={businessSetup.placeholders.businessName}
                label={businessSetup.businessName}
                maxLength={LIMITS.businessName}
                autoComplete="organization"
                aria-required="true"
                value={values.business_name}
                error={errors.business_name}
                onChange={set("business_name")}
              />
              <TextField
                name="email"
                compact
                placeholder={businessSetup.placeholders.businessEmail}
                label={businessSetup.businessEmail}
                icon={MailIcon}
                type="text"
                inputMode="email"
                maxLength={LIMITS.email}
                aria-required="true"
                value={values.email}
                error={errors.email}
                onChange={set("email")}
              />
              <TextField
                name="phone_number"
                compact
                placeholder={businessSetup.placeholders.phoneNumber}
                label={businessSetup.phoneNumber}
                optionalLabel={labels.optional}
                icon={PhoneIcon}
                type="text"
                inputMode="tel"
                autoComplete="tel"
                maxLength={LIMITS.phoneNumber}
                value={values.phone_number}
                error={errors.phone_number}
                onChange={set("phone_number")}
              />
              <TextField
                name="country"
                compact
                placeholder={businessSetup.placeholders.country}
                label={businessSetup.country}
                optionalLabel={labels.optional}
                icon={GlobeIcon}
                maxLength={LIMITS.country}
                autoComplete="country-name"
                value={values.country}
                error={errors.country}
                onChange={set("country")}
              />
              <TextField
                name="exchange_rate"
                compact
                placeholder={businessSetup.placeholders.exchangeRate}
                label={businessSetup.exchangeRate}
                inputMode="numeric"
                aria-required="true"
                value={values.exchange_rate}
                error={errors.exchange_rate}
                onChange={set("exchange_rate")}
              />
              <TextField
                name="address"
                compact
                placeholder={businessSetup.placeholders.address}
                label={businessSetup.address}
                optionalLabel={labels.optional}
                icon={MapPinIcon}
                autoComplete="street-address"
                value={values.address}
                onChange={set("address")}
              />
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-sm font-medium text-foreground">{businessSetup.logo}</span>
                  <span className="text-sm text-muted-foreground">{labels.optional}</span>
                </div>
                <LogoPicker
                  texts={{ upload: businessSetup.upload, replace: businessSetup.replace, remove: businessSetup.remove, hint: businessSetup.logoHint, preview: businessSetup.logoPreview }}
                  logo={logo}
                  error={logoError ? message(logoError).title : undefined}
                  onChange={setLogo}
                  onError={setLogoError}
                />
              </div>
            </>
          ) : (
            <>
              <TextField
                name="branch.branch_name"
                compact
                placeholder={businessSetup.placeholders.branchName}
                label={businessSetup.branchName}
                hint={businessSetup.branchHint}
                maxLength={LIMITS.branchName}
                aria-required="true"
                value={values["branch.branch_name"]}
                disabled={pending}
                error={errors["branch.branch_name"]}
                onChange={set("branch.branch_name")}
                className="sm:col-span-2"
              />
              <TextField
                name="branch.address"
                compact
                placeholder={businessSetup.placeholders.branchAddress}
                label={businessSetup.branchAddress}
                optionalLabel={labels.optional}
                value={values["branch.address"]}
                disabled={pending}
                onChange={set("branch.address")}
              />
              <TextField
                name="branch.contact_information"
                compact
                placeholder={businessSetup.placeholders.contactInformation}
                label={businessSetup.contactInformation}
                optionalLabel={labels.optional}
                value={values["branch.contact_information"]}
                disabled={pending}
                onChange={set("branch.contact_information")}
              />
            </>
          )}
          <div className="flex flex-col-reverse gap-3 border-t pt-4 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">{businessSetup.requiredNote}</p>
            {step === 1 ? (
              <Button type="submit" className={actionClass}>
                {businessSetup.continue}
                <ArrowRightIcon aria-hidden="true" data-icon="inline-end" />
              </Button>
            ) : (
              <div className="flex flex-col-reverse gap-3 sm:flex-row">
                <Button type="button" variant="outline" disabled={pending} onClick={() => goTo(1)} className={actionClass}>
                  <ArrowLeftIcon aria-hidden="true" data-icon="inline-start" />
                  {businessSetup.back}
                </Button>
                <PendingButton compact pending={pending} className={actionClass}>
                  {businessSetup.submit}
                  <ArrowRightIcon aria-hidden="true" data-icon="inline-end" />
                </PendingButton>
              </div>
            )}
          </div>
        </AuthCard>
      </Form>
    </div>
  );
}
