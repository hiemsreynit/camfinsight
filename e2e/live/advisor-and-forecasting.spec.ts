import { expect, test } from "@playwright/test";
import { expectCleanPage, openSignedIn, requireSession } from "./helpers";

requireSession();

test("the AI Advisor lists the account's saved conversations and opens one with its messages", async ({ page }) => {
  await openSignedIn(page, "/advisor");
  // Desktop: the list is beside the chat; phone: behind the Conversations button
  const conversations = page.getByRole("button", { name: "Conversations", exact: true }).filter({ visible: true });
  if (await conversations.count()) await conversations.click();
  const list = page.locator('[data-slot="session-list"], [data-slot="sheet-content"]').filter({ visible: true }).first();
  await expect(list.getByRole("link", { name: "New conversation" })).toBeVisible();
  const rows = list.locator('a[href^="/advisor/"]');
  if ((await rows.count()) === 0) test.skip(true, "The signed-in account has no saved conversations.");
  await rows.first().click();
  await expect(page).toHaveURL(/\/advisor\/[0-9a-f-]{36}$/);
  await expect(page.locator('[data-slot="conversation"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-slot="user-bubble"]').filter({ visible: true }).first()).toBeVisible();
  await expectCleanPage(page);
});

test("forecasting uses the account's real transaction history (no empty-history error)", async ({ page }) => {
  await openSignedIn(page, "/forecasting");
  await expect(page.locator("h1").filter({ visible: true }).first()).toBeVisible();
  // Before the pagination fix the history was always empty, so every forecast failed this way
  await expect(page.getByText("The transaction API returned an invalid page.")).toHaveCount(0);
  await expectCleanPage(page);
});

test("branch comparison loads (it read an invalid page before the pagination fix)", async ({ page }) => {
  await openSignedIn(page, "/branches");
  await expect(page.getByText("The transaction API returned an invalid page.")).toHaveCount(0);
  await expectCleanPage(page);
});
