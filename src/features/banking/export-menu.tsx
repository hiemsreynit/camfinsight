"use client";

import { DownloadIcon } from "lucide-react";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toCsv } from "@/lib/csv";
import { downloadBytes, MIME } from "@/lib/download";
import { toXlsx } from "@/lib/xlsx";
import { exportFile, m, transactionsTab } from "./content";
import { getTransactionsExport, type TransactionQuery } from "./banking-service";
import { useBankingCall } from "./use-banking-api";

export function ExportMenu({ id, query, total }: { id: string; query: TransactionQuery; total: number }) {
  const call = useBankingCall();
  function run(format: "csv" | "xlsx") {
    if (total === 0) {
      notify({ title: m.M56, tone: "warning" });
      return;
    }
    const result = call((env) => getTransactionsExport(env, id, { ...query, format }));
    const data = result?.body.data;
    if (!data) return;
    if (format === "csv") downloadBytes(data.file_name, toCsv(data.columns, data.rows), MIME.csv);
    else downloadBytes(data.file_name, toXlsx(exportFile.sheet, data.columns, data.rows) as BlobPart, MIME.xlsx);
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" variant="outline" className="h-10 gap-2 px-4" />}>
        <DownloadIcon aria-hidden="true" />
        {transactionsTab.export}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuItem className="h-10" onClick={() => run("csv")}>
          {transactionsTab.exportCsv}
        </DropdownMenuItem>
        <DropdownMenuItem className="h-10" onClick={() => run("xlsx")}>
          {transactionsTab.exportXlsx}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
