import { skipLink } from "@/features/landing/content";
import { SiteFooter } from "@/features/landing/site-footer";
import { SiteNav } from "@/features/landing/site-nav";

export default function MarketingLayout({ children }: LayoutProps<"/">) {
  return (
    <div data-landing className="flex flex-1 flex-col overflow-x-clip bg-background wrap-anywhere">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        {skipLink}
      </a>
      <SiteNav />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
