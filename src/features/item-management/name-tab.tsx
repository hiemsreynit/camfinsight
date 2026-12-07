"use client";

import { useRef } from "react";
import { MoreHorizontalIcon, SearchXIcon } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterMenu } from "@/components/shared/filter-menu";
import { ListFooter } from "@/components/shared/list-footer";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { notify } from "@/components/shared/toaster";
import type { useView } from "@/lib/use-view";
import { badges, categoriesTab, fill, itemsPage, labels, noFilterMatch, noMatch, toasts, unitsTab } from "./content";
import { changeItemCategoryStatusAction, changeUnitStatusAction } from "./actions";
import { useItemRows } from "./item-rows-provider";
import type { NameKind } from "./name-dialog";
import { nameView, queryNames, type ActiveFilter, type NameRow } from "./queries";
import { SearchBox } from "@/components/shared/search-box";

export function NameTab({
  kind,
  view,
  canWrite,
  onEdit,
}: {
  kind: NameKind;
  view: ReturnType<typeof useView>;
  canWrite: boolean;
  onEdit: (id: string, opener: HTMLElement | null) => void;
}) {
  const { rows, reload } = useItemRows();
  const copy = kind === "categories" ? categoriesTab : unitsTab;
  const current = nameView(view.params);
  const page = queryNames(kind, rows, current);
  const searching = current.q.trim() !== "";
  const statusOptions: { value: ActiveFilter; label: string }[] = [
    { value: "all", label: itemsPage.statusAll },
    { value: "active", label: itemsPage.statusActive },
    { value: "inactive", label: itemsPage.statusInactive },
  ];
  const statusLabel = statusOptions.find((option) => option.value === current.status)?.label ?? itemsPage.statusAll;

  function toggle(row: NameRow) {
    const next = !row.is_active;
    const action = next ? "ACTIVATE" : "DEACTIVATE";
    if (kind === "categories") {
      void changeItemCategoryStatusAction(row.id, action).then(async (res) => {
        if (!res.ok) throw new Error(res.message);
        await reload();
        notify({ title: next ? toasts.categoryActivated.title : toasts.categoryDeactivated.title });
      }).catch((error) => notify({ title: "The category status couldn't be changed", text: error instanceof Error ? error.message : "The category status could not be updated.", tone: "error" }));
    } else {
      void changeUnitStatusAction(row.id, action).then(async (res) => {
        if (!res.ok) throw new Error(res.message);
        await reload();
        notify({ title: next ? toasts.unitActivated.title : toasts.unitDeactivated.title });
      }).catch((error) => notify({ title: "The unit status couldn't be changed", text: error instanceof Error ? error.message : "The unit status could not be updated.", tone: "error" }));
    }
  }

  return (
    <>
      <p className="text-sm text-muted-foreground">{copy.subtitle}</p>
      <section className="rounded-xl border bg-card">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <SearchBox label={copy.search} q={current.q} onSearch={view.setSearch} />
          <FilterMenu
            triggerLabel={fill(itemsPage.status, { status: statusLabel })}
            value={current.status}
            options={statusOptions}
            onChange={(status) => view.set({ status: status === "all" ? null : status })}
          />
        </div>
        {page.total === 0 ? (
          <EmptyState
            icon={<SearchXIcon />}
            title={searching ? fill(noMatch[kind].title, { search: current.q.trim() }) : noFilterMatch[kind].title}
            text={searching ? noMatch[kind].text : undefined}
          >
            <Button type="button" variant="outline" className="h-10 px-4" onClick={() => view.set(searching ? { q: null } : { status: null })}>
              {searching ? noMatch[kind].clear : noFilterMatch[kind].clear}
            </Button>
          </EmptyState>
        ) : (
          <>
            <div className="hidden md:block">
              <Table className="min-w-[36rem] [&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4">
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">{copy.columnName}</TableHead>
                    <TableHead scope="col" className="text-right">
                      {copy.columnItems}
                    </TableHead>
                    <TableHead scope="col">{copy.columnStatus}</TableHead>
                    {canWrite ? <TableHead className="w-12" /> : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {page.rows.map((row) => (
                    <TableRow key={row.id} data-row={row.id}>
                      <TableCell className="max-w-80 truncate font-medium" title={row.name}>
                        {row.name}
                      </TableCell>
                      <TableCell className="text-right font-numeric tabular-nums">{row.count}</TableCell>
                      <TableCell>
                        <Status active={row.is_active} />
                      </TableCell>
                      {canWrite ? (
                        <TableCell className="w-12 text-right">
                          <NameMenu kind={kind} row={row} onEdit={onEdit} onToggle={toggle} />
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ul className="divide-y md:hidden">
              {page.rows.map((row) => (
                <li key={row.id} data-row={row.id} className="flex items-center justify-between gap-3 p-4">
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="truncate text-sm font-medium" title={row.name}>
                      {row.name}
                    </span>
                    <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <Status active={row.is_active} />
                      <span className="font-numeric tabular-nums">
                        {copy.columnItems} · {row.count}
                      </span>
                    </span>
                  </div>
                  {canWrite ? <NameMenu kind={kind} row={row} onEdit={onEdit} onToggle={toggle} /> : null}
                </li>
              ))}
            </ul>
            <ListFooter
              page={page}
              showing={copy.showing}
              labels={{ pagination: labels.pagination, previous: labels.previousPage, next: labels.nextPage }}
              onPageChange={view.setPage}
            />
          </>
        )}
      </section>
    </>
  );
}

const Status = ({ active }: { active: boolean }) => <StatusBadge tone={active ? "success" : "neutral"}>{active ? badges.active : badges.inactive}</StatusBadge>;

function NameMenu({ kind, row, onEdit, onToggle }: { kind: NameKind; row: NameRow; onEdit: (id: string, opener: HTMLElement | null) => void; onToggle: (row: NameRow) => void }) {
  const copy = kind === "categories" ? categoriesTab : unitsTab;
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger ref={trigger} render={<Button variant="ghost" size="icon" className="size-10" aria-label={fill(labels.actionsFor, { name: row.name })} />}>
        <MoreHorizontalIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuItem className="h-10" onClick={() => onEdit(row.id, trigger.current)}>
          {copy.edit}
        </DropdownMenuItem>
        <DropdownMenuItem className="h-10" onClick={() => onToggle(row)}>
          {row.is_active ? copy.deactivate : copy.activate}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
