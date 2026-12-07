import { expect, test } from "@playwright/test";

const description =
  "CamFinSight helps small retail businesses in Cambodia keep their books, understand their cash and plan ahead, in USD or KHR.";

test("LND-R35 the page has its title and description, and the same two for sharing", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("CamFinSight");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", description);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", "CamFinSight");
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", description);
});

// The share image is src/app/(marketing)/opengraph-image.png, 1200x630. Next adds its
// og:image tags. Its host isn't asserted until hosting is set (TRD.md Q7).
test("LND-R35 the page has the 1200x630 Open Graph image", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);
  await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute("content", "1200");
  await expect(page.locator('meta[property="og:image:height"]')).toHaveAttribute("content", "630");
  await expect(page.locator('meta[property="og:image:type"]')).toHaveAttribute("content", "image/png");
});
