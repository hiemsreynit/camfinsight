"use client";

import { useState, useEffect } from "react";
import { InfoIcon, SearchIcon, UsersIcon } from "lucide-react";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterMenu } from "@/components/shared/filter-menu";
import { ListFooter } from "@/components/shared/list-footer";
import { ScreenLoad } from "@/components/shared/screen-load";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { orderBranches, type ManagerStatus } from "@/lib/branch-helpers";
import { useFocusOnArrival } from "@/lib/use-focus";
import { useView } from "@/lib/use-view";
import { BranchListSkeleton } from "./branch-skeleton";
import { answers, fill, labels, managerList } from "./content";
import { ManagerDialogs } from "./manager-dialogs";
import { ManagerCard, ManagerTableRow } from "./manager-row";
import type { ManagerAction } from "./manager-actions";
import { PageHeader } from "./page-header";
import { managerView, queryManagers } from "./queries";
import { InviteManagerDialog } from "./invite-manager-dialog";
import { ReassignDialog } from "./reassign-dialog";
import { useManagerActions } from "./use-manager-actions";
import { useReassign } from "./use-reassign";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import type { ManagerRow } from "@/lib/business-rows";
import { listBranchManagersAction, listBranchesAction } from "./actions";

const NONE = "";
const INVITATION_HOURS = 24;

const statusLabels: Record<ManagerStatus, string> = {
  PENDING_ACTIVATION: managerList.statusPending,
  INVITATION_EXPIRED: managerList.statusExpired,
  AWAITING_PASSWORD_CHANGE: managerList.statusAwaiting,
  ACTIVE: managerList.statusActive,
  DEACTIVATED: managerList.statusDeactivated,
};

export function ManagerList() {
  const root = useFocusOnArrival();
  const view = useView();
  const { rows, update } = useBusinessRows();
  const actions = useManagerActions();
  const reassign = useReassign();
  const [inviting, setInviting] = useTransientDialog<{ opener: HTMLElement | null } | null>(null);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void Promise.all([listBranchesAction("all"), listBranchManagersAction()]).then(([branchesRes, managersRes]) => {
      if (!active) return;
      if (!branchesRes.ok || !managersRes.ok) throw new Error("Branch manager data could not be loaded.");
      setLoadState("ready");
      update((prev) => {
        const branches = branchesRes.data;
        const managers: ManagerRow[] = managersRes.data.map((m) => {
            const isActive = m.status !== "DEACTIVATED";
            const requiresPasswordChange = m.status === "AWAITING_PASSWORD_CHANGE";
            const sentAt = m.invited_at ?? null;
            return {
              user: {
                user_id: m.user_id,
                user_name: m.user_name,
                email: m.email,
                role_name: "BRANCH_MANAGER",
                branch_id: m.branch?.branch_id ?? null,
                business_id: prev.business.business_id,
                is_email_verified: null,
                requires_password_change: requiresPasswordChange,
                is_active: isActive,
                google_account_id: null,
                telegram_chat_id: null,
                profile_picture: null,
                language: "English",
                deleted_at: null,
              },
              invitation: {
                status: m.status === "INVITATION_EXPIRED" ? "EXPIRED" : "INVITED",
                sent_at: sentAt,
                // An invitation is valid for 24 hours from when it was sent (identity-service InvitationService.VALIDITY)
                expires_at: sentAt ? new Date(Date.parse(sentAt) + INVITATION_HOURS * 3_600_000).toISOString() : null,
                accepted_at: m.activated_at ?? null,
                branch_id: m.branch?.branch_id ?? null,
              },
              last_sent_ms: null,
              invited_this_session: false,
              api_status: m.status,
            };
          });

        return { ...prev, branches, managers };
      });
    }).catch(() => {
      if (active) setLoadState("error");
    });
    return () => {
      active = false;
    };
  }, [update, attempt]);

  const current = managerView(view.params);
  const page = queryManagers(rows.managers, current);
  const [text, setText] = useState(current.q);

  const statusOptions = [{ value: NONE, label: managerList.allStatuses }, ...(Object.keys(statusLabels) as ManagerStatus[]).map((value) => ({ value, label: statusLabels[value] }))];
  const branchOptions = [{ value: NONE, label: managerList.allBranches }, ...orderBranches(rows.branches).map((b) => ({ value: b.branch_id, label: b.branch_name }))];
  const statusValue = current.status ?? NONE;
  const branchValue = branchOptions.some((option) => option.value === current.branch) ? (current.branch ?? NONE) : NONE;

  const searching = current.q.trim() !== "";
  const anyManagers = rows.managers.some((row) => !row.user.deleted_at);

  function onAction(action: ManagerAction, row: ManagerRow, opener: HTMLElement | null) {
    if (action === "deactivate" || action === "remove" || action === "cancel_invite") actions.request(action, row.user.user_id, opener);
    else if (action === "reactivate") actions.reactivate(row.user.user_id);
    else if (action === "resend") actions.resend(row.user.user_id);
    else reassign.request(row.user.user_id, opener);
  }

  return (
    <div ref={root} className="flex flex-col gap-6">
      <PageHeader page="managers" onInvite={(opener) => setInviting({ opener })} />
      <ScreenLoad
        state={loadState}
        skeleton={<BranchListSkeleton withCards={false} />}
        errorText={answers.loadFailed}
        retryLabel={answers.tryAgain}
        onRetry={() => {
          setLoadState("loading");
          setAttempt((value) => value + 1);
        }}
      >
        <section className="rounded-xl border bg-card">
          <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
            <div className="relative w-full sm:max-w-xs">
              <SearchIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                aria-label={managerList.search}
                placeholder={managerList.search}
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  view.setSearch(event.target.value);
                }}
                className="h-10 pl-9 text-sm md:text-sm"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <FilterMenu
                triggerLabel={`${managerList.filterStatus}: ${statusOptions.find((option) => option.value === statusValue)?.label ?? ""}`}
                value={statusValue}
                options={statusOptions}
                onChange={(status) => view.set({ status: status === NONE ? null : status })}
              />
              <FilterMenu
                triggerLabel={`${managerList.filterBranch}: ${branchOptions.find((option) => option.value === branchValue)?.label ?? ""}`}
                value={branchValue}
                options={branchOptions}
                onChange={(branch) => view.set({ branch: branch === NONE ? null : branch })}
              />
            </div>
          </div>

          {page.total === 0 ? (
            !anyManagers ? (
              <EmptyState icon={<UsersIcon />} title={managerList.noManagers} />
            ) : searching ? (
              <EmptyState icon={<UsersIcon />} title={fill(managerList.noMatch.title, { search: current.q.trim() })} text={managerList.noMatch.text} />
            ) : (
              <EmptyState icon={<UsersIcon />} title={managerList.noMatchFilters} />
            )
          ) : (
            <>
              <div className="hidden md:block">
                <Table className="min-w-[56rem] [&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4">
                  <TableHeader>
                    <TableRow>
                      {[managerList.columnManager, managerList.columnBranch, managerList.columnStatus, managerList.columnActivity, managerList.columnAdded].map((head) => (
                        <TableHead key={head} scope="col">
                          {head}
                        </TableHead>
                      ))}
                      <TableHead />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {page.rows.map(({ row, status }) => (
                      <ManagerTableRow
                        key={row.user.user_id}
                        row={row}
                        status={status}
                        branch={rows.branches.find((b) => b.branch_id === row.user.branch_id)}
                        busy={actions.busyOf(row.user.user_id)}
                        onAction={onAction}
                      />
                    ))}
                  </TableBody>
                </Table>
              </div>
              <ul className="divide-y md:hidden">
                {page.rows.map(({ row, status }) => (
                  <ManagerCard
                    key={row.user.user_id}
                    row={row}
                    status={status}
                    branch={rows.branches.find((b) => b.branch_id === row.user.branch_id)}
                    busy={actions.busyOf(row.user.user_id)}
                    onAction={onAction}
                  />
                ))}
              </ul>
              <ListFooter
                page={page}
                showing={managerList.showing}
                labels={{ pagination: labels.pagination, previous: labels.previousPage, next: labels.nextPage }}
                onPageChange={view.setPage}
              />
            </>
          )}
        </section>

        <aside className="flex gap-3 rounded-xl border border-primary/20 bg-accent p-4 text-accent-foreground">
          <InfoIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          <div className="flex flex-col gap-0.5">
            <p className="text-sm font-semibold">{managerList.infoTitle}</p>
            <p className="text-sm">{managerList.infoText}</p>
          </div>
        </aside>
      </ScreenLoad>
      <ManagerDialogs controller={actions} />
      <ReassignDialog controller={reassign} />
      <InviteManagerDialog state={inviting} onClose={() => setInviting(null)} />
    </div>
  );
}
