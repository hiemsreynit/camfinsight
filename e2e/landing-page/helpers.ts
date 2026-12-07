import type { Page } from "@playwright/test";

// The page's background as 0-255 red, green, blue. Computed colors can be oklch(), so
// a canvas converts them.
export async function backgroundRgb(page: Page): Promise<number[]> {
  return page.evaluate(() => {
    const context = document.createElement("canvas").getContext("2d")!;
    context.fillStyle = getComputedStyle(document.body).backgroundColor;
    context.fillRect(0, 0, 1, 1);
    return Array.from(context.getImageData(0, 0, 1, 1).data).slice(0, 3);
  });
}

export function average(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

// Waits until the page has stopped scrolling (smooth scrolling takes a moment)
export async function settleScroll(page: Page) {
  await page.waitForFunction(
    () =>
      new Promise<boolean>((resolve) => {
        const first = window.scrollY;
        setTimeout(() => resolve(window.scrollY === first), 250);
      }),
    undefined,
    { timeout: 8000, polling: 300 },
  );
}

// The bottom edge of the sticky nav
export async function navBottom(page: Page): Promise<number> {
  return page.evaluate(() => document.querySelector("header")!.getBoundingClientRect().bottom);
}

// Waits until a section sits just below the nav, fully shown (after a hash jump)
export async function settleOnSection(page: Page, id: string) {
  await page.waitForFunction(
    (target) => {
      const el = document.getElementById(target)!;
      const nav = document.querySelector("header")!.getBoundingClientRect().bottom;
      const top = el.getBoundingClientRect().top;
      return top >= nav - 1 && top <= nav + 40 && getComputedStyle(el).opacity === "1";
    },
    id,
    { timeout: 8000 },
  );
  await page.waitForTimeout(300);
}
