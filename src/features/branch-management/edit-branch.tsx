"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { HistoryIcon, PackageIcon, UsersIcon } from "lucide-react";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { Fresh } from "@/components/shared/fresh";
import { NotFoundScreen } from "@/components/shared/not-found-screen";
import { notify } from "@/components/shared/toaster";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useFocusOnArrival } from "@/lib/use-focus";
import { BranchDialogs } from "./branch-dialogs";
import { BranchForm } from "./branch-form";
import { addBranchPage, answers, editBranchPage, fill, header, labels, toasts } from "./content";
import { findBranch } from "./rules";
import { useBranchActions } from "./use-branch-actions";
import { updateBranchAction } from "./actions";

export function EditBranch({ branch_id }: { branch_id: string }) {
  return (
    <Fresh>
      <EditScreen branch_id={branch_id} />
    </Fresh>
  );
}

function EditScreen({ branch_id }: { branch_id: string }) {
  const root = useFocusOnArrival();
  const router = useRouter();
  const { rows, update } = useBusinessRows();
  const actions = useBranchActions();
  const switchRef = useRef<HTMLElement>(null);
  const branch = findBranch(rows.branches, branch_id);
  if (!branch) return <NotFoundScreen title={answers.branchNotFound} href="/branches" linkLabel={answers.backToBranches} />;

  const main = rows.branches.find((b) => b.is_main_branch);
  const name = branch.branch_name;
  const stays = [
    { icon: HistoryIcon, text: editBranchPage.staysItems[0] },
    { icon: UsersIcon, text: editBranchPage.staysItems[1] },
    { icon: PackageIcon, text: editBranchPage.staysItems[2] },
  ];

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
              <BreadcrumbLink render={<Link href={`/branches/${branch.branch_id}`} className="inline-flex h-10 items-center" />}>{name}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{editBranchPage.crumb}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <div>
          <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
            {fill(editBranchPage.title, { branch_name: name })}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{editBranchPage.subtitle}</p>
        </div>
      </div>

      <div className="app-rise grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <BranchForm
          cardTitle={addBranchPage.card}
          initial={{ branch_name: name, address: branch.address ?? "", contact_information: branch.contact_information ?? "" }}
          branches={rows.branches}
          exceptBranchId={branch.branch_id}
          submitLabel={editBranchPage.save}
          cancelLabel={editBranchPage.cancel}
          cancelHref={`/branches/${branch.branch_id}`}
          onSave={async (fields) => {
            const result = await updateBranchAction(branch.branch_id, {
              branch_name: fields.branch_name.trim(),
              address: fields.address.trim() || null,
              contact_information: fields.contact_information.trim() || null,
            });
            if (!result.ok) {
              notify({ title: result.message ?? "Branch update failed. Please try again.", tone: "error" });
              return;
            }
            const updatedBranch = { ...result.data, branch_id: result.data.branch_id ?? branch.branch_id };
            update((current) => ({ ...current, branches: current.branches.map((row) => row.branch_id === branch.branch_id ? updatedBranch : row) }));
            notify({ title: toasts.branchUpdated.title, text: fill(toasts.branchUpdated.text, { branch_name: fields.branch_name.trim() }) });
            router.push(`/branches/${branch.branch_id}`);
          }}
          after={
            <>
              <section className="flex flex-col gap-3 rounded-xl border bg-card p-5">
                <h2 className="text-base font-semibold">{editBranchPage.mainTitle}</h2>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span id="main-switch-label" className="text-sm font-medium">
                      {fill(editBranchPage.mainSwitch, { branch_name: name })}
                    </span>
                    <span id="main-switch-note" className="text-sm text-muted-foreground">
                      {branch.is_main_branch
                        ? fill(editBranchPage.mainDisabled, { branch_name: name })
                        : fill(editBranchPage.mainNote, { main_name: main?.branch_name ?? "" })}
                    </span>
                  </div>
                  <Switch
                    ref={switchRef}
                    checked={branch.is_main_branch}
                    disabled={branch.is_main_branch || !branch.is_active}
                    aria-labelledby="main-switch-label"
                    aria-describedby="main-switch-note"
                    onCheckedChange={(checked) => {
                      // Turning it on opens the same confirm as the row's Set as main; the switch moves only once confirmed
                      if (checked) actions.request("set_main", branch, switchRef.current);
                    }}
                  />
                </div>
              </section>

              <section className="flex flex-col gap-3 rounded-xl border border-destructive/30 bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <h2 className="text-base font-semibold">{branch.is_active ? editBranchPage.deactivateTitle : editBranchPage.reactivateTitle}</h2>
                  <p className="text-sm text-muted-foreground">
                    {branch.is_active ? editBranchPage.deactivateText : fill(editBranchPage.reactivateText, { branch_name: name })}
                  </p>
                </div>
                <Button
                  type="button"
                  variant={branch.is_active ? "destructive" : "outline"}
                  className="h-10 px-4"
                  onClick={(event) => actions.request(branch.is_active ? "deactivate" : "reactivate", branch, event.currentTarget)}
                >
                  {branch.is_active ? editBranchPage.deactivate : editBranchPage.reactivate}
                </Button>
              </section>
            </>
          }
        />

        <section className="rounded-xl border bg-card p-5">
          <h2 className="mb-3 text-base font-semibold">{editBranchPage.staysTitle}</h2>
          <ul className="flex flex-col gap-3">
            {stays.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3 text-sm text-muted-foreground">
                <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                  <Icon className="size-4" />
                </span>
                <span className="pt-1.5">{text}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <BranchDialogs controller={actions} />
    </div>
  );
}
