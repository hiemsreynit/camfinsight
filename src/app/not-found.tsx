import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/shared/logo";

export const metadata: Metadata = { title: "Page not found · CamFinSight" };

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-6 text-center">
      <Logo name="CamFinSight" className="mb-6 text-2xl" />
      <h1 className="text-4xl font-bold tracking-tight">404 - Page not found</h1>
      <p className="mt-2 text-muted-foreground">The page you are looking for does not exist or has been moved.</p>
      <div className="mt-6">
        <Link
          href="/dashboard"
          className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-xs transition-colors hover:bg-primary/80"
        >
          Return to Dashboard
        </Link>
      </div>
    </main>
  );
}
