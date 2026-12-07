import {
  BanknoteIcon,
  CalendarClockIcon,
  ClipboardCheckIcon,
  FileTextIcon,
  FileUpIcon,
  PackageIcon,
  PiggyBankIcon,
  PlugZapIcon,
  ReceiptTextIcon,
  TagIcon,
  TrendingUpDownIcon,
  UnlinkIcon,
  Undo2Icon,
  type LucideIcon,
} from "lucide-react";
import type { AlertType, NotificationFeed } from "@/lib/types/notifications";
import { cn } from "@/lib/utils";

const ICONS: Record<AlertType, LucideIcon> = {
  DUE_DATE: CalendarClockIcon,
  STOCK: PackageIcon,
  IMPORT: FileUpIcon,
  MONTHLY_REPORT: FileTextIcon,
  UNMATCHED_LINES: UnlinkIcon,
  INTEGRATION_FAILURE: PlugZapIcon,
  REVENUE_DRIFT: TrendingUpDownIcon,
  BUDGET_EXCEEDED: PiggyBankIcon,
  REVIEW_SUBMITTED: ClipboardCheckIcon,
  REVIEW_RETURNED: Undo2Icon,
  REVIEW_SIGNED_OFF: ClipboardCheckIcon,
  CATEGORY_REQUEST: TagIcon,
  DAILY_SALES: ReceiptTextIcon,
  INVOICE_PAID: BanknoteIcon,
};

/** The icon of an alert type, bare, for a line of text */
export function KindIcon({ type, className }: { type: AlertType; className?: string }) {
  const Icon = ICONS[type];
  return <Icon aria-hidden="true" className={className} />;
}

export function AlertIcon({ type, feed, className }: { type: AlertType; feed: NotificationFeed; className?: string }) {
  const Icon = ICONS[type];
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-lg",
        feed === "FINANCIAL" ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground",
        className,
      )}
    >
      <Icon className="size-4" />
    </span>
  );
}
