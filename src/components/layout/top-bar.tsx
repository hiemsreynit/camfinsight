import { usePathname } from "next/navigation";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Skeleton } from "@/components/ui/skeleton";
import type { User } from "@/lib/types/authentication";
import { OwnerMenu } from "./owner-menu";
import { shellContent as t } from "./shell-content";

export function TopBar({
  user,
  menuButton,
  bell,
  bankingControls,
  branchControls = null,
  demo = false,
}: {
  user: User | null;
  /** The phone sheet's trigger, which shows below `lg:` */
  menuButton: React.ReactNode;
  bell: React.ReactNode;
  bankingControls?: React.ReactNode;
  branchControls?: React.ReactNode;
  demo?: boolean;
}) {
  const pathname = usePathname();
  const onBanking = bankingControls !== undefined && (pathname === "/banking" || pathname.startsWith("/banking/"));
  return (
    <header data-slot="top-bar" className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 border-b bg-card px-4 md:px-6 print:hidden">
      {menuButton}
      <div className="ml-auto flex min-w-0 items-center gap-2">
        {onBanking ? (
          bankingControls
        ) : (
          branchControls
        )}
        {bell}
        <ThemeToggle labels={{ toDark: t.themeToDark, toLight: t.themeToLight }} buttonClassName="size-10 text-muted-foreground" />
        {user === null ? <Skeleton className="size-10 rounded-full md:h-10 md:w-44 md:rounded-lg" /> : <OwnerMenu user={user} demo={demo} />}
      </div>
    </header>
  );
}
