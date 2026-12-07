"use client";

import { BanIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { Button } from "@/components/ui/button";
import { customerDetails, fill, labels, messages } from "./content";
import { customerDisplayName } from "./queries";
import { useSalesRows } from "./sales-rows-provider";
import type { CustomerActionState, CustomerActionsController } from "./use-customer-actions";

function finalFocusOf(opener: HTMLElement | null | undefined) {
  return () => {
    if (opener && opener.isConnected && opener.offsetParent !== null) return opener;
    return Array.from(document.querySelectorAll<HTMLElement>("h1")).find((heading) => heading.offsetParent !== null) ?? true;
  };
}

export function CustomerConfirmDialogs({ controller }: { controller: CustomerActionsController }) {
  const { pending, close } = controller;
  const { rows } = useSalesRows();
  const [last, setLast] = useState<CustomerActionState>(controller.state);
  if (controller.state && controller.state !== last) setLast(controller.state);
  const state = controller.state ?? last;
  const customer = state ? rows.customers.find((row) => row.customer_id === state.customer_id) : undefined;
  if (!state) return null;
  // A deleted customer is gone from the rows as its dialog closes, and its text goes blank for that moment
  const name = customer ? customerDisplayName(customer) : "";
  const open = controller.state !== null;

  if (state.kind === "blocked") {
    return (
      <AppDialog
        icon={<Trash2Icon />}
        iconTone="destructive"
        closeLabel={labels.close}
        open={open}
        onOpenChange={(next) => !next && close()}
        pending={pending}
        finalFocus={finalFocusOf(state.opener)}
        title={customerDetails.delete}
        description={messages.customerHasInvoices}
        footer={
          <>
            <Button type="button" variant="outline" className="h-10 px-4" onClick={close}>
              {customerDetails.close}
            </Button>
            {customer?.is_active ? (
              <Button type="button" className="h-10 px-4" onClick={controller.deactivateInstead}>
                {customerDetails.deactivateInstead}
              </Button>
            ) : null}
          </>
        }
      >
        {controller.error ? <p role="alert" className="text-sm text-destructive">{controller.error}</p> : null}
      </AppDialog>
    );
  }

  const deactivating = state.kind === "deactivate";
  return (
    <AppDialog
      icon={deactivating ? <BanIcon /> : <Trash2Icon />}
      iconTone="destructive"
      closeLabel={labels.close}
      open={open}
      onOpenChange={(next) => !next && close()}
      pending={pending}
      finalFocus={finalFocusOf(state.opener)}
      title={deactivating ? customerDetails.deactivate : customerDetails.delete}
      description={fill(deactivating ? messages.deactivateCustomer : messages.deleteCustomer, { customer_name: name })}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={close}>
            {labels.cancel}
          </Button>
          <PendingButton type="button" compact variant="destructive" pending={pending} onClick={deactivating ? controller.confirmDeactivate : controller.confirmDelete}>
            {deactivating ? customerDetails.deactivate : customerDetails.delete}
          </PendingButton>
        </>
      }
    >
      {controller.error ? <p role="alert" className="text-sm text-destructive">{controller.error}</p> : null}
    </AppDialog>
  );
}
