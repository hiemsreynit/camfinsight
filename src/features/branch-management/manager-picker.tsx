"use client";

import { Combobox as ComboboxPrimitive } from "@base-ui/react";
import { Field } from "@base-ui/react/field";
import { ChevronDownIcon, XIcon } from "lucide-react";
import { useId, useMemo, useRef } from "react";
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from "@/components/ui/combobox";
import { InputGroupAddon, InputGroupButton } from "@/components/ui/input-group";
import { orderManagers } from "@/lib/branch-helpers";
import { isListed, type BusinessRows } from "@/lib/business-rows";
import { addBranchPage, managerList } from "./content";
import { ReassignNotices } from "./reassign-notices";

type Option = { value: string; label: string; email: string; branch_name: string };

export function ManagerPicker({ rows, user_id, disabled, onChange }: { rows: BusinessRows; user_id: string | null; disabled: boolean; onChange: (user_id: string | null) => void }) {
  const options = useMemo<Option[]>(
    () =>
      orderManagers(rows.managers.filter((row) => isListed(row) && row.user.is_active)).map((row) => ({
        value: row.user.user_id,
        label: row.user.user_name,
        email: row.user.email,
        branch_name: rows.branches.find((branch) => branch.branch_id === row.user.branch_id)?.branch_name ?? "",
      })),
    [rows],
  );
  const chosen = rows.managers.find((row) => row.user.user_id === user_id);
  // The list is as wide as the whole field, its buttons included, not only the text input
  const anchor = useRef<HTMLDivElement>(null);
  const showId = useId();

  return (
    <Field.Root disabled={disabled} className="flex flex-col items-stretch gap-1.5 md:col-span-2">
      <Field.Label className="text-sm font-medium">{addBranchPage.manager}</Field.Label>
      <Combobox
        items={options}
        value={options.find((option) => option.value === user_id) ?? null}
        disabled={disabled}
        isItemEqualToValue={(item: Option, value: Option) => item.value === value.value}
        filter={(item: Option, query: string) => `${item.label} ${item.email}`.toLowerCase().includes(query.trim().toLowerCase())}
        onValueChange={(option: Option | null) => onChange(option?.value ?? null)}
      >
        <div ref={anchor}>
          <ComboboxInput showTrigger={false} placeholder={managerList.search} className="h-10 w-full" disabled={disabled}>
            <InputGroupAddon align="inline-end" className="gap-0 py-0 pr-0">
              {chosen ? (
                <ComboboxPrimitive.Clear aria-label={addBranchPage.clearManager} render={<InputGroupButton variant="ghost" className="size-10 p-0" />} disabled={disabled}>
                  <XIcon aria-hidden="true" />
                </ComboboxPrimitive.Clear>
              ) : null}
              <ComboboxPrimitive.Trigger aria-labelledby={showId} render={<InputGroupButton variant="ghost" className="size-10 p-0 data-pressed:bg-transparent" />} disabled={disabled}>
                <span id={showId} className="sr-only">
                  {addBranchPage.showManagers}
                </span>
                <ChevronDownIcon aria-hidden="true" className="text-muted-foreground" />
              </ComboboxPrimitive.Trigger>
            </InputGroupAddon>
          </ComboboxInput>
        </div>
        <ComboboxContent anchor={anchor}>
          <ComboboxEmpty>{options.length === 0 ? managerList.noManagers : addBranchPage.managerNoMatch}</ComboboxEmpty>
          <ComboboxList>
            {(option: Option) => (
              <ComboboxItem key={option.value} value={option} className="min-h-10">
                <span className="flex min-w-0 flex-col wrap-anywhere">
                  <span className="font-medium">{option.label}</span>
                  <span className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                    <span>{option.email}</span>
                    <span>{option.branch_name}</span>
                  </span>
                </span>
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      <p className="text-sm text-muted-foreground">{addBranchPage.managerHint}</p>
      {chosen ? (
        <div className="mt-1.5 flex flex-col gap-3">
          <ReassignNotices manager={chosen} rows={rows} />
        </div>
      ) : null}
    </Field.Root>
  );
}
