import type { Metadata } from "next";
import { InvoiceTemplateScreen } from "@/features/profile-and-business/invoice-template-screen";
import { pageTitles } from "@/features/profile-and-business/content";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.invoiceTemplate };

export default function InvoiceTemplatePage() {
  return <InvoiceTemplateScreen />;
}
