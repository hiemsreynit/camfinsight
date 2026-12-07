import { expect, test } from "@playwright/test";
import { expectCleanPage, openSignedIn, requireSession, watchProblems } from "./helpers";

requireSession();

// Every main signed-in page loads real data from the backend (or its honest empty or error state),
// with a heading, no server errors, no raw values and no sideways scroll. Read-only.
const ROUTES = [
  "/dashboard",
  "/banking",
  "/financial-records/transactions",
  "/financial-records/bills",
  "/financial-records/receipts",
  "/financial-records/categories",
  "/financial-records/categories/rules",
  "/financial-records/reconciliation",
  "/sales/invoices",
  "/sales/customers",
  "/sales/payments",
  "/items",
  "/items/sales",
  "/items/adjustments",
  "/branches",
  "/branches/managers",
  "/advisor",
  "/forecasting",
  "/forecasting/scenarios/new",
  "/monthly-reports",
  "/notifications",
  "/notifications/preferences",
  "/settings/profile",
  "/settings/business",
  "/settings/security",
  "/settings/integrations",
];

for (const route of ROUTES) {
  test(`${route} loads for the signed-in account`, async ({ page }) => {
    const problems = watchProblems(page);
    await openSignedIn(page, route);
    // A page of the app, or the forbidden screen a branch manager gets on an owner-only page
    await expect(page.locator("h1").filter({ visible: true }).first()).toBeVisible();
    await expectCleanPage(page);
    expect(problems, "server errors or uncaught errors while the page was open").toEqual([]);
  });
}

test("a reload keeps the session and shows the same page", async ({ page }) => {
  await openSignedIn(page, "/dashboard");
  const heading = await page.locator("h1").filter({ visible: true }).first().textContent();
  await page.reload();
  await openSignedIn(page, "/dashboard");
  await expect(page.locator("h1").filter({ visible: true }).first()).toHaveText(heading ?? "");
});
