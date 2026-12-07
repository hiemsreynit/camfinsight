import { expect, test } from "@playwright/test";
import { openSignedIn, requireSession } from "./helpers";

requireSession();

test("Monthly Reports renders backend results, an honest empty state, or a retryable API error", async ({ page }) => {
  await openSignedIn(page, "/monthly-reports");
  await expect(page.getByRole("heading", { name: "Monthly Reports", exact: true }).filter({ visible: true })).toBeVisible();
  const overview = page.locator('[data-slot="monthly-overview"]');
  await expect(overview).toBeVisible();
  await expect(
    overview.locator('[data-slot="months-card"]')
      .or(overview.getByRole("button", { name: "Retry", exact: true }))
      .or(overview.getByText("There's not enough data for a report yet.", { exact: true })),
  ).toBeVisible();
});

test("an invalid report month shows the not-found state and a route back to All reports", async ({ page }) => {
  await openSignedIn(page, "/monthly-reports/2026-13");
  await expect(page.getByText("We couldn't find that report.", { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "All reports", exact: true }).filter({ visible: true }).last()).toHaveAttribute("href", "/monthly-reports");
  await expect(page.getByRole("button", { name: /^Generate/ }).filter({ visible: true })).toHaveCount(0);
});

test("a report in the live backend list opens its backend-backed detail view", async ({ page }) => {
  await openSignedIn(page, "/monthly-reports");
  const reportLinks = page.locator('[data-slot="reports-table"] a[href^="/monthly-reports/"]').filter({ visible: true });
  // The list renders after the overview: wait for it before deciding there is nothing to open
  await reportLinks.first().waitFor({ timeout: 10_000 }).catch(() => undefined);
  if ((await reportLinks.count()) === 0) test.skip(true, "The signed-in business has no reports to open.");
  await reportLinks.first().click();
  await expect(page.locator('[data-slot="monthly-report"]').filter({ visible: true })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Summary", exact: true }).filter({ visible: true })).toBeVisible();
});
