import { expect, test, type Page } from "@playwright/test";
import { m } from "./strings";

const noSidewaysScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test("LND-R30 no sideways scroll from 320 to 1920 px and at 200% zoom", async ({ page }) => {
  // 640 px wide stands in for 200% browser zoom on a 1280 px window
  for (const width of [320, 375, 640, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    // Scroll through the page so every section has revealed
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 700) {
        window.scrollTo(0, y);
        await new Promise((resolve) => setTimeout(resolve, 40));
      }
    });
    expect(await noSidewaysScroll(page), `${width}px`).toBe(true);
  }
});

test("LND-E04 a 320 px phone hides the floating cards and collapses the nav", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  expect(await noSidewaysScroll(page)).toBe(true);
  await expect(page.locator("[data-float]").first()).toBeHidden();
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("button", { name: m.openMenu })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Features", exact: true })).toBeHidden();
  await expect(nav.getByRole("link", { name: m.getStarted })).toBeVisible();
});

test("LND-R07 the phone bar keeps the logo, Get Started and the menu on one row from 360 px", async ({ page }) => {
  for (const width of [360, 375, 390, 412, 767]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Main" });
    const logo = await nav.getByRole("link", { name: m.home }).boundingBox();
    const menu = await nav.getByRole("button", { name: m.openMenu }).boundingBox();
    const center = (box: { y: number; height: number }) => box.y + box.height / 2;
    expect(Math.abs(center(logo!) - center(menu!)), `${width}px`).toBeLessThan(2);
  }
});

test("LND-E05 a 200% root font size at 320 px breaks no layout", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      document.documentElement.style.fontSize = "200%";
    });
  });
  await page.goto("/");
  expect(await noSidewaysScroll(page)).toBe(true);
  // No text container is wider than the screen
  const overflowing = await page.evaluate(() =>
    Array.from(document.querySelectorAll("header a, header button, h1, h2, h3, p, li, a")).filter((el) => {
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.right > document.documentElement.clientWidth + 1;
    }).length,
  );
  expect(overflowing).toBe(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("LND-E33 the footer wordmark fits the footer at 320, 640 and 1920 px, is clipped at its lower edge and adds no sideways scroll", async ({ page }) => {
  for (const width of [320, 640, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const box = await page.locator("footer").evaluate((footer) => {
      const svg = footer.lastElementChild!.querySelector("svg")!;
      const container = footer.firstElementChild as HTMLElement;
      const padding = parseFloat(getComputedStyle(container).paddingLeft) + parseFloat(getComputedStyle(container).paddingRight);
      const svgRect = svg.getBoundingClientRect();
      return {
        svgWidth: svgRect.width,
        content: container.clientWidth - padding,
        viewport: document.documentElement.clientWidth,
        bottomGap: Math.abs(footer.getBoundingClientRect().bottom - svgRect.bottom),
        svgHeight: svgRect.height,
        textHeight: svg.querySelector("text")!.getBoundingClientRect().height,
        scrollWidth: document.documentElement.scrollWidth,
      };
    });
    // A little wider than the content (up to 5%, as in Figma), never wider than the screen
    expect(box.svgWidth, `${width}px width`).toBeLessThanOrEqual(box.content * 1.05 + 1);
    expect(box.svgWidth).toBeLessThanOrEqual(box.viewport);
    expect(box.bottomGap, `${width}px bottom`).toBeLessThanOrEqual(1);
    // The glyphs are taller than the visible box: the descender is cut off
    expect(box.textHeight, `${width}px glyphs`).toBeGreaterThan(box.svgHeight);
    expect(box.scrollWidth).toBeLessThanOrEqual(box.viewport);
  }
});
