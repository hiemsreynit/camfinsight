import { expect, test } from "@playwright/test";

// React reports a server/client mismatch as a console error. The scroll-reveal controller
// and the theme script change the DOM, so make sure they only do it once React owns it.
for (const colorScheme of ["light", "dark"] as const) {
  test(`LND-R28 loading and scrolling the page logs no hydration error (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    const problems: string[] = [];
    page.on("console", (message) => {
      if (/hydrat/i.test(message.text()) && ["error", "warning"].includes(message.type())) problems.push(message.text());
    });
    page.on("pageerror", (error) => {
      if (/hydrat/i.test(error.message)) problems.push(error.message);
    });

    // A stored choice too, since the theme script changes <html> before React starts
    await page.addInitScript(() => localStorage.setItem("theme", "dark"));
    await page.goto("/");
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 700) {
        window.scrollTo(0, y);
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    });
    await page.waitForTimeout(500);
    expect(problems).toEqual([]);
  });
}
