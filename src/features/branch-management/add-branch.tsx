"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { Fresh } from "@/components/shared/fresh";
import { notify } from "@/components/shared/toaster";
import { reassignManager } from "@/lib/business-rows";
import { useFocusOnArrival } from "@/lib/use-focus";
import { BranchForm } from "./branch-form";
import { addBranchPage, fill, header, labels, toasts } from "./content";
import { BanknoteIcon, ChartLineIcon, PackageIcon, UserPlusIcon } from "lucide-react";
import { ManagerChoiceCard, managerChoiceErrors, NO_MANAGER, type ManagerChoice, type ManagerChoiceErrors } from "./manager-choice";
import { createBranchAction, inviteBranchManagerAction, reassignBranchManagerAction } from "./actions";

/** One per "What happens next" item, in order */
const NEXT_ICONS = [BanknoteIcon, PackageIcon, UserPlusIcon, ChartLineIcon];

export function AddBranch() {
  return (
    <Fresh>
      <AddBranchScreen />
    </Fresh>
  );
}

function AddBranchScreen() {
  const root = useFocusOnArrival();
  const router = useRouter();
  const { rows, update } = useBusinessRows();
  const [choice, setChoice] = useState<ManagerChoice>(NO_MANAGER);
  const [choiceErrors, setChoiceErrors] = useState<ManagerChoiceErrors>({});
  const managerId = choice.kind === "existing" ? choice.user_id : null;

  return (
    <div ref={root} className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Breadcrumb aria-label={labels.breadcrumb}>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href="/branches" className="inline-flex h-10 items-center" />}>{header.title}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{addBranchPage.title}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <div>
          <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
            {addBranchPage.title}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{addBranchPage.subtitle}</p>
        </div>
      </div>

      <div className="app-rise grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <BranchForm
          cardTitle={addBranchPage.card}
          initial={{ branch_name: "", address: "", contact_information: "" }}
          branches={rows.branches}
          submitLabel={addBranchPage.submit}
          note={addBranchPage.note}
          failedNote={addBranchPage.failedSubmit}
          cancelLabel={addBranchPage.cancel}
          cancelHref="/branches"
          sections={(pending) => (
            <ManagerChoiceCard
              rows={rows}
              choice={choice}
              errors={choiceErrors}
              disabled={pending}
              onChange={(next) => {
                setChoice(next);
                setChoiceErrors({});
              }}
            />
          )}
          validateMore={() => {
            const errors = managerChoiceErrors(choice, rows);
            setChoiceErrors(errors);
            return errors;
          }}
          onSave={async (fields) => {
            const branch_name = fields.branch_name.trim();
            const manager = rows.managers.find((row) => row.user.user_id === managerId);
            const res = await createBranchAction({
              branch_name,
              address: fields.address.trim() || null,
              contact_information: fields.contact_information.trim() || null,
            });
            if (!res.ok) {
              notify({ title: addBranchPage.failedSubmit, tone: "error" });
              return;
            }
            let reassigned = false;
            if (manager) {
              const reassignment = await reassignBranchManagerAction(manager.user.user_id, res.data.branch_id);
              reassigned = reassignment.ok;
              if (!reassignment.ok) notify({ title: reassignment.message ?? addBranchPage.failedSubmit, tone: "error" });
            }
            update((current) => {
              const withBranch = { ...current, branches: [...current.branches, res.data] };
              return manager && reassigned ? reassignManager(withBranch, manager.user.user_id, res.data.branch_id) : withBranch;
            });
            notify({ title: toasts.branchAdded.title, text: fill(toasts.branchAdded.text, { branch_name }) });
            if (manager && reassigned) notify({ title: toasts.managerReassigned.title, text: fill(toasts.managerReassigned.text, { user_name: manager.user.user_name, branch_name }) });
            // Invited only once the branch exists: an invitation names its branch
            if (choice.kind === "invite") {
              const invited = await inviteBranchManagerAction({ user_name: choice.name.trim(), email: choice.email.trim(), branch_id: res.data.branch_id });
              notify(invited.ok ? { title: fill(addBranchPage.invited, { email: choice.email.trim() }) } : { title: addBranchPage.inviteFailed, tone: "error" });
            }
            router.push("/branches");
          }}
        />
        <section className="rounded-xl border bg-card p-5">
          <h2 className="mb-3 text-base font-semibold">{addBranchPage.nextTitle}</h2>
          <ul className="flex flex-col gap-3 text-sm text-muted-foreground">
            {addBranchPage.nextItems.map((item, index) => {
              const Icon = NEXT_ICONS[index] ?? BanknoteIcon;
              return (
                <li key={item} className="flex items-start gap-3">
                  <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                    <Icon className="size-4" />
                  </span>
                  <span className="pt-1.5">{item}</span>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}
