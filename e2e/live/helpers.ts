import { expect, test, type Page } from "@playwright/test";

/**
 * Live tests run against the real backend (GATEWAY_URL) as a real signed-in account. They need a
 * Playwright storage state saved after signing in with a TEST account:
 *
 *   npx playwright codegen --save-storage=.playwright-auth/state.json http://localhost:3100/sign-in
 *   PLAYWRIGHT_STORAGE_STATE=.playwright-auth/state.json npx playwright test e2e/live
 *
 * Without it every live test is skipped. They only read: they never create, change or delete records.
 */
export function requireSession() {
  test.skip(!process.env.PLAYWRIGHT_STORAGE_STATE, "Set PLAYWRIGHT_STORAGE_STATE to a signed-in storage state to run live tests.");
}

/** Problems seen while a page was open: uncaught errors and failed same-origin requests */
export function watchProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(`page error: ${error.message.slice(0, 200)}`));
  page.on("response", (response) => {
    const url = new URL(response.url());
    if (url.origin === new URL(page.url() || "http://localhost").origin && response.status() >= 500) problems.push(`${response.status()} ${url.pathname}`);
  });
  return problems;
}

/** Opens a signed-in route and waits until its loading skeletons are gone. Fails if the session was refused. */
export async function openSignedIn(page: Page, path: string) {
  await page.goto(path);
  await expect(page, "the session was refused: save a fresh storage state").not.toHaveURL(/\/sign-in(\?|$)/);
  await expect(page.locator('[aria-busy="true"]').filter({ visible: true })).toHaveCount(0, { timeout: 30_000 });
}

/** Nothing a user should never see: serialized objects, raw error text or a page wider than the screen */
export async function expectCleanPage(page: Page) {
  const body = page.locator("body");
  await expect(body).not.toContainText("[object Object]");
  await expect(body).not.toContainText(/\bundefined\b|\bNaN\b|Invalid Date/);
  await expect(body).not.toContainText(/TypeError|ReferenceError|Unexpected token|stack trace|ECONNREFUSED/i);
  const sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(sideways, "the page scrolls sideways").toBeLessThanOrEqual(1);
}
