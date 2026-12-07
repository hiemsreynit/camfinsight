"use client";

import { AlertCircleIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { shellContent as t } from "./shell-content";

export function SessionLoadError() {
  const router = useRouter();
  return (
    <main className="grid min-h-svh place-items-center p-4">
      <EmptyState icon={<AlertCircleIcon />} title={t.loadError}>
        <Button type="button" variant="outline" className="h-10 px-4" onClick={() => router.refresh()}>
          {t.tryAgain}
        </Button>
      </EmptyState>
    </main>
  );
}
