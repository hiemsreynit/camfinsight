"use client";

import { MapPinIcon } from "lucide-react";
import { Field } from "@base-ui/react/field";
import { Form } from "@base-ui/react/form";
import { useRef, useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { RequiredMark } from "@/components/shared/text-field";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { importAction, labels } from "./content";
import { replaceIntegration } from "./integration-rows";
import { startImportAction } from "./actions";
import { useUpdateRows } from "./use-update-rows";

export type LocationState = { key: number; integration_id: string; opener: HTMLElement | null; locations?: { location_id: string; name: string }[] } | null;

const FORM_ID = "location-form";

export function LocationDialog({ state, onClose }: { state: LocationState; onClose: () => void }) {
  const [last, setLast] = useState(state);
  if (state && state !== last) setLast(state);
  const shown = state ?? last;
  if (!shown) return null;
  // Keyed by the request, so each open starts with no choice
  return <Body key={shown.key} open={state !== null} shown={shown} onClose={onClose} />;
}

function Body({ open, shown, onClose }: { open: boolean; shown: NonNullable<LocationState>; onClose: () => void }) {
  const update = useUpdateRows();
  const [calling, setCalling] = useState(false);
  const pending = calling;
  const root = useRef<HTMLDivElement>(null);
  const [locationId, setLocationId] = useState("");
  const [error, setError] = useState<string | undefined>();
  const options = (shown.locations ?? []).map((location) => ({ value: location.location_id, label: location.name }));
  const { integration_id, opener } = shown;

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (!options.some((option) => option.value === locationId)) {
      setError(importAction.locationRequired);
      root.current?.querySelector<HTMLElement>('[data-field="location_id"]')?.focus();
      return;
    }
    setCalling(true);
    void startImportAction(integration_id, locationId).then((answer) => {
      setCalling(false);
      if (answer.ok) {
        update((rows) => replaceIntegration(rows, answer.data));
        onClose();
      } else {
        setError(answer.message);
      }
    });
  }

  return (
    <AppDialog
      icon={<MapPinIcon />}
      closeLabel={labels.close}
      open={open}
      onOpenChange={(next) => !next && onClose()}
      pending={pending}
      finalFocus={() => {
        // The store's heading when the button has gone (a run started), otherwise the button that opened the dialog
        if (opener && opener.isConnected && opener.offsetParent !== null) return opener;
        return Array.from(document.querySelectorAll<HTMLElement>(`[data-row="${integration_id}"] h3`)).find((heading) => heading.offsetParent !== null) ?? true;
      }}
      title={importAction.button}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {labels.cancel}
          </Button>
          <PendingButton form={FORM_ID} compact pending={pending}>
            {importAction.button}
          </PendingButton>
        </>
      }
    >
      <div ref={root} data-slot="location-form">
        <Form id={FORM_ID} onSubmit={submit} className="flex flex-col gap-4">
          <Field.Root name="location_id" disabled={pending} className="flex min-w-0 flex-col items-stretch gap-1.5">
            <div className="flex items-baseline gap-2">
              <Field.Label className="text-sm font-medium">{importAction.locationField}</Field.Label>
              <RequiredMark />
            </div>
            <Select
              value={locationId === "" ? null : locationId}
              items={options}
              onValueChange={(next) => {
                setLocationId(String(next ?? ""));
                setError(undefined);
              }}
            >
              <SelectTrigger data-size="field" data-field="location_id" className="h-10 w-full" aria-invalid={error ? true : undefined} aria-required="true">
                <SelectValue />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                {options.map((option) => (
                  <SelectItem key={option.value} value={option.value} className="min-h-10">
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {error ? <p className="text-sm text-destructive">{error}</p> : null}
          </Field.Root>
        </Form>
      </div>
    </AppDialog>
  );
}
