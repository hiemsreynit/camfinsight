import type { Metadata } from "next";
import { Suspense } from "react";
import { CategoriesFallback, CategoriesScreen } from "@/features/financial-records/categories-screen";
import { pageTitles } from "@/features/financial-records/content";

export const instant = false;

export const metadata: Metadata = { title: pageTitles.categories };

export default function CategoriesPage() {
  return (
    <Suspense fallback={<CategoriesFallback />}>
      <CategoriesScreen />
    </Suspense>
  );
}
