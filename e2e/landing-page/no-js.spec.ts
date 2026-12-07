import { expect, test } from "@playwright/test";
import { average, backgroundRgb } from "./helpers";
import { cta, footer, m, navLinks } from "./strings";

// Scripts off: LND-E01. Runs in both projects and both colour schemes.
for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} system theme`, () => {
    test.use({ javaScriptEnabled: false, colorScheme });

    test("LND-E01 with JS off every section is visible, links work, the phone links show, the nav keeps its resting look and the page follows the system theme", async ({
      page,
    }, testInfo) => {
      await page.goto("/");
      const isPhone = testInfo.project.name === "phone";

      // Every section and its text is visible, none hidden by a reveal pre-state
      for (const id of ["integrations", "features", "roles", "on-your-phone", "testimonials", "guides", "get-started"]) {
        const opacity = await page.locator(`#${id}`).evaluate((el) => getComputedStyle(el).opacity);
        expect(opacity, `#${id} opacity`).toBe("1");
      }
      await expect(page.getByRole("heading", { name: cta.heading })).toBeVisible();
      await expect(page.getByText(footer.tagline)).toBeVisible();

      // The three phones are visible and in place
      const phones = await page.locator("[data-phone]").evaluateAll((els) =>
        els.map((el) => ({ visibility: getComputedStyle(el).visibility, transform: getComputedStyle(el).transform })),
      );
      expect(phones).toHaveLength(3);
      for (const phone of phones) expect(phone).toEqual({ visibility: "visible", transform: "none" });

      // The nav keeps its resting look: no scrolled attribute, even after scrolling
      await page.evaluate(() => window.scrollTo(0, 400));
      await expect(page.locator("header")).not.toHaveAttribute("data-scrolled", /.*/);

      // The menu button and the theme toggle are gone; the phone links show instead
      await expect(page.getByRole("button", { name: m.openMenu })).toBeHidden();
      await expect(page.getByRole("button", { name: /Switch to (dark|light) theme/ })).toBeHidden();
      if (isPhone) {
        const nav = page.locator("header");
        for (const link of navLinks) await expect(nav.getByRole("link", { name: link.name, exact: true }).last()).toBeVisible();
        await expect(nav.getByRole("link", { name: m.login, exact: true }).last()).toBeVisible();
      }

      // A plain in-page link works
      await page.locator('a[href="#features"]:visible').first().click();
      expect(new URL(page.url()).hash).toBe("#features");

      // The page follows the system theme
      const lightness = average(await backgroundRgb(page));
      if (colorScheme === "dark") expect(lightness).toBeLessThan(60);
      else expect(lightness).toBeGreaterThan(200);
    });
  });
}
