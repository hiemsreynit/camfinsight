"use client";

import { toasts } from "@/features/authentication/content";
import { setFlashToast } from "@/lib/flash-toast";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { PendingButton } from "@/components/shared/pending-button";
import { fill } from "@/lib/fill";
import { formatDate } from "@/lib/format";
import { closesOn } from "@/lib/restore-day";
import { endSessionAction, restoreBusinessAction } from "@/lib/session/actions";
import { freshPage } from "@/lib/session/fresh-page";
import { HOME_PATH, SIGN_IN_PATH } from "@/lib/session/cookies";
import { FOCUS, useArrivalFocus } from "@/lib/use-focus";
import { restore } from "./content";
import { FormNotice } from "./form-notice";

export function RestoreBusiness({ deletedAt }: { deletedAt?: string | null }) {
  const [refusal, setRefusal] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const { root, focusNext } = useArrivalFocus("h1");

  const day = formatDate(closesOn(deletedAt ?? new Date().toISOString()));

  async function restoreIt() {
    setRefusal(null);
    setPending(true);
    try {
      const result = await restoreBusinessAction();
      if (!result.ok) {
        if (result.code === "RESTORE_PERIOD_EXPIRED") {
          setRefusal(restore.periodEnded);
        } else if (result.code === "BUSINESS_NOT_DELETED") {
          setRefusal(restore.notDeleted);
        } else {
          setRefusal("We couldn't restore your business. Please try again.");
        }
        focusNext(FOCUS.alert);
        return;
      }
      freshPage(HOME_PATH);
    } finally {
      setPending(false);
    }
  }

  function signOut() {
    void endSessionAction().finally(() => {
      setFlashToast(toasts.signedOut);
      freshPage(SIGN_IN_PATH);
    });
  }

  return (
    <div ref={root} className="rounded-xl border bg-card p-5 sm:p-8">
      <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
        {restore.heading}
      </h1>
      <p className="mt-2 text-base text-muted-foreground">{fill(restore.text, { date: day })}</p>
      {refusal ? <FormNotice tone="error" className="mt-6">{refusal}</FormNotice> : null}
      <div className="mt-6 flex flex-wrap gap-3">
        <PendingButton type="button" compact pending={pending} onClick={restoreIt}>
          {restore.restore}
        </PendingButton>
        <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={signOut}>
          {restore.signOut}
        </Button>
      </div>
    </div>
  );
}
