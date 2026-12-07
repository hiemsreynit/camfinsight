import type { Metadata } from "next";
import { Suspense } from "react";
import { pageTitles } from "@/features/banking/content";
import { UploadStep } from "@/features/banking/import/upload-step";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.import };

export default function ImportPage() {
  return (
    <Suspense fallback={null}>
      <UploadStep />
    </Suspense>
  );
}
