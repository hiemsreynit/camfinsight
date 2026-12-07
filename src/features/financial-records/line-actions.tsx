"use client";

import { ChevronDownIcon, FilePlusIcon, FlagIcon, LinkIcon, SlashIcon } from "lucide-react";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import type { StatementLine } from "@/lib/types/reconciliations";
import { fill, workspace } from "./content";
import { CategoriseDialog } from "./categorise-dialog";
import { ExcludeDialog } from "./exclude-dialog";
import { DiscrepancyDialog, FlagDialog } from "./flag-dialog";
import { MatchDialog } from "./match-dialog";
import { UnmatchDialog } from "./unmatch-dialog";
import { CategorisingDialog } from "./post-transaction-dialog";
import { recordName } from "./line-table";
import { lineAction, lineRequest, type LineAction, type LineView, type ReconciliationDetail } from "./financial-service";
import { useLineCall } from "./use-line-call";

type Dialog = { kind: "flag" | "details" | "exclude" | "match" | "post" | "categorise" | "unmatch"; line: StatementLine } | null;

export function useLineActions(detail: ReconciliationDetail) {
  const call = useLineCall();
  const [dialog, setDialog] = useTransientDialog<Dialog>(null);
  const id = detail.reconciliation.reconciliation_id;
  const currency = detail.account.currency;
  const close = () => setDialog(null);

  const run = (line: StatementLine, action: LineAction, done: (view: LineView | undefined, last: boolean) => void) =>
    call.run(`${action}-${line.statement_line_id}`, (current, caller) => lineAction(current, caller, id, line.statement_line_id, action, lineRequest(caller, line)), {
      onOk: (answer) => done(detail.lines.find((item) => item.line.statement_line_id === line.statement_line_id), answer.data!.totals.counts.to_do === 0),
    });

  const actions = (view: LineView) => {
    const { line } = view;
    const key = (action: string) => `${action}-${line.statement_line_id}`;
    switch (line.match_status) {
      case "SUGGESTED":
        return (
          <>
            <Button type="button" variant="ghost" className="h-10 px-3 text-primary" disabled={call.isPending(key("not-a-match"))} onClick={() => run(line, "not-a-match", () => notify({ title: workspace.suggestionRemoved.title, text: fill(workspace.suggestionRemoved.text, { line: line.description }) }))}>
              {workspace.notAMatch}
            </Button>
            <Button
              type="button"
              className="h-10 px-4"
              disabled={call.isPending(key("confirm"))}
              onClick={() =>
                run(line, "confirm", (item, last) => notify({ title: workspace.confirmed.title, text: `${fill(workspace.confirmed.text, { line: line.description, record: item?.record ? recordName(item) : "" })}${last ? ` ${workspace.confirmed.last}` : ""}` }))
              }
            >
              {workspace.confirm}
            </Button>
          </>
        );
      case "UNMATCHED":
        if (view.record) {
          return (
            <Button type="button" className="h-10 px-4" onClick={() => setDialog({ kind: "categorise", line })}>
              {workspace.categoriseAndMatch}
            </Button>
          );
        }
        return (
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" className="h-10 gap-2 px-3" aria-label={fill(workspace.actionsFor, { line: line.description })} />}>
              {workspace.chooseAction}
              <ChevronDownIcon aria-hidden="true" className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-52">
              <DropdownMenuItem className="h-10" onClick={() => setDialog({ kind: "match", line })}>
                <LinkIcon aria-hidden="true" />
                {workspace.matchManually}
              </DropdownMenuItem>
              <DropdownMenuItem className="h-10" onClick={() => setDialog({ kind: "post", line })}>
                <FilePlusIcon aria-hidden="true" />
                {workspace.postAsNew}
              </DropdownMenuItem>
              <DropdownMenuItem className="h-10" onClick={() => setDialog({ kind: "flag", line })}>
                <FlagIcon aria-hidden="true" />
                {workspace.flagWithNote}
              </DropdownMenuItem>
              <DropdownMenuItem className="h-10" onClick={() => setDialog({ kind: "exclude", line })}>
                <SlashIcon aria-hidden="true" />
                {workspace.excludeLine}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        );
      case "DISCREPANCY":
        return (
          <Button type="button" variant="outline" className="h-10 px-3" onClick={() => setDialog({ kind: "details", line })}>
            {workspace.discrepancyOpen}
          </Button>
        );
      case "MATCHED":
        return (
          <Button type="button" variant="outline" className="h-10 px-3" onClick={() => setDialog({ kind: "unmatch", line })}>
            {workspace.unmatch}
          </Button>
        );
      case "EXCLUDED":
        return (
          <Button type="button" variant="outline" className="h-10 px-3" disabled={call.isPending(key("restore"))} onClick={() => run(line, "restore", () => notify({ title: workspace.restored.title, text: fill(workspace.restored.text, { line: line.description }) }))}>
            {workspace.restore}
          </Button>
        );
      default:
        return null;
    }
  };

  const dialogs = dialog ? (
    dialog.kind === "flag" ? (
      <FlagDialog reconciliation_id={id} line={dialog.line} currency={currency} onClose={close} />
    ) : dialog.kind === "match" ? (
      <MatchDialog reconciliation_id={id} line={dialog.line} account={detail.account} onClose={close} />
    ) : dialog.kind === "unmatch" ? (
      <UnmatchDialog reconciliation_id={id} line={dialog.line} record={detail.lines.find((item) => item.line.statement_line_id === dialog.line.statement_line_id)?.record ?? null} onClose={close} />
    ) : dialog.kind === "post" ? (
      <CategorisingDialog mode="post" reconciliation_id={id} line={dialog.line} account={detail.account} file={detail.document?.file_name ?? ""} onClose={close} />
    ) : dialog.kind === "categorise" ? (
      <CategoriseDialog reconciliation_id={id} line={dialog.line} account={detail.account} file={detail.document?.file_name ?? ""} onClose={close} />
    ) : dialog.kind === "exclude" ? (
      <ExcludeDialog reconciliation_id={id} line={dialog.line} currency={currency} onClose={close} />
    ) : (
      <DiscrepancyDialog line={dialog.line} currency={currency} canEdit onEdit={() => setDialog({ kind: "flag", line: dialog.line })} onClose={close} />
    )
  ) : null;
  return { actions, dialogs, openPost: (line: StatementLine) => setDialog({ kind: "post", line }) };
}
