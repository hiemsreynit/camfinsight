"use client";

import { Field } from "@base-ui/react/field";
import { Form } from "@base-ui/react/form";
import { CheckIcon, MailIcon, UserIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PendingButton } from "@/components/shared/pending-button";
import { TextField } from "@/components/shared/text-field";
import { notify } from "@/components/shared/toaster";
import { cacheProfilePicture, clearCachedProfilePicture } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Profile } from "@/lib/api/auth";
import { focusFirstInvalid } from "@/lib/form-utils";
import { removeProfilePictureAction, updateProfileAction } from "@/lib/session/actions";
import type { Language } from "@/lib/types/authentication";
import { FOCUS, useFocusAfterRender } from "@/lib/use-focus";
import { authMessages, profileEdit, profileView, toasts, words } from "./content";
import { FormNotice } from "./form-notice";
import { PicturePicker, type PictureRefusal } from "./picture-picker";
import { LIMITS, userNameError } from "./rules";

export function ProfileForm({
  user,
  onUpdated,
  onDone,
}: {
  user: Profile;
  onUpdated: (profile: Profile) => void;
  onDone: () => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(user.user_name);
  const [language, setLanguage] = useState<Language>(user.language);
  const [nameError, setNameError] = useState<string | undefined>();
  const [preview, setPreview] = useState<{ url: string; file: File } | null>(null);
  const [refusal, setRefusal] = useState<PictureRefusal | undefined>();
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const { root, focusNext } = useFocusAfterRender();

  const stored = user.profile_picture ?? null;
  const dirty = name.trim() !== user.user_name || language !== user.language || preview !== null;

  function replacePreview(next: { url: string; file: File } | null) {
    if (preview) URL.revokeObjectURL(preview.url);
    setPreview(next);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !dirty) return;
    const error = userNameError(name);
    setNameError(error);
    setServerError(null);
    if (error) {
      focusFirstInvalid(event.currentTarget, { user_name: error });
      return;
    }

    const form = event.currentTarget;
    setPending(true);
    try {
      const formData = new FormData();
      formData.append("user_name", name.trim());
      formData.append("language", language);
      if (preview) {
        formData.append("profile_picture", preview.file);
      }

      const result = await updateProfileAction(formData);
      if (!result.ok) {
        if (result.code === "INVALID_PROFILE_PICTURE_FILE" || result.code === "PROFILE_PICTURE_TOO_LARGE") {
          setRefusal(result.code);
          return;
        }
        if (result.fields?.user_name) {
          setNameError(result.fields.user_name);
          focusFirstInvalid(form, { user_name: result.fields.user_name });
          return;
        }
        setServerError(authMessages.INTERNAL_ERROR);
        focusNext(FOCUS.alert);
        return;
      }

      if (preview && result.data.profile_picture) {
        await cacheProfilePicture(result.data.profile_picture, preview.file);
      }
      replacePreview(null);
      onUpdated(result.data);
      router.refresh();
      notify({ title: toasts.profileUpdated });
      onDone();
    } finally {
      setPending(false);
    }
  }

  async function removePhoto() {
    if (preview && !stored) {
      replacePreview(null);
      setRefusal(undefined);
      return;
    }
    setPending(true);
    setServerError(null);
    try {
      const result = await removeProfilePictureAction();
      if (!result.ok) {
        setServerError(authMessages.INTERNAL_ERROR);
        focusNext(FOCUS.alert);
        return;
      }
      clearCachedProfilePicture(stored);
      replacePreview(null);
      setRefusal(undefined);
      onUpdated(result.data);
      router.refresh();
      notify({ title: toasts.profileUpdated });
    } finally {
      setPending(false);
    }
  }

  function cancel() {
    if (pending) return;
    replacePreview(null);
    onDone();
  }

  return (
    <Form onSubmit={submit} className="flex flex-col gap-6">
      <div ref={root} className="flex flex-col gap-6">
        {serverError ? <FormNotice tone="error">{serverError}</FormNotice> : null}

        <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
          <h3 className="text-base font-semibold">{profileEdit.photo}</h3>
          <PicturePicker
            name={name || user.user_name}
            shown={preview?.url ?? stored}
            error={refusal}
            busy={pending}
            onPicked={(url, file) => replacePreview({ url, file })}
            onError={setRefusal}
            onRemove={() => void removePhoto()}
          />
        </section>

        <section className="flex flex-col gap-5 rounded-xl border bg-card p-5">
          <h3 className="text-base font-semibold">{profileEdit.details}</h3>
          <div className="grid gap-5 md:grid-cols-2">
            <TextField
              name="user_name"
              icon={UserIcon}
              compact
              label={profileView.fullName}
              autoComplete="name"
              aria-required="true"
              maxLength={LIMITS.userName}
              value={name}
              disabled={pending}
              error={nameError}
              onChange={(event) => {
                setName(event.target.value);
                setNameError(undefined);
              }}
            />
            <Field.Root name="language" disabled={pending} className="flex flex-col items-stretch gap-1.5">
              <Field.Label className="text-sm font-medium">{profileView.language}</Field.Label>
              <Select
                value={language}
                onValueChange={(val) => val && setLanguage(val as Language)}
                items={[
                  { value: "English", label: words.english },
                  { value: "Khmer", label: words.khmer },
                ]}
              >
                <SelectTrigger data-size="field" className="h-10 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent alignItemWithTrigger={false}>
                  <SelectItem value="English" className="h-10">
                    {words.english}
                  </SelectItem>
                  <SelectItem value="Khmer" className="h-10">
                    {words.khmer}
                  </SelectItem>
                </SelectContent>
              </Select>
            </Field.Root>
            <TextField name="email" compact icon={MailIcon} label={profileView.email} value={user.email} disabled readOnly />
            <TextField
              name="role"
              compact
              label={profileView.role}
              value={user.role_name === "BUSINESS_OWNER" ? words.roleOwner : words.roleManager}
              disabled
              readOnly
            />
          </div>
        </section>
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={cancel}>
          {words.cancel}
        </Button>
        <PendingButton compact pending={pending} disabled={!dirty}>
          <CheckIcon aria-hidden="true" />
          {words.save}
        </PendingButton>
      </div>
    </Form>
  );
}
