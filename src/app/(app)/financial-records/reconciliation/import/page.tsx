import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { pageTitles } from "@/features/financial-records/content";

export const metadata: Metadata = { title: pageTitles.importStatement };
export const instant = false;

export default function ImportStatementPage() {
  redirect("/banking/import?from=%2Ffinancial-records%2Freconciliation");
}
