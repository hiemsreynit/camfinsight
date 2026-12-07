import { expect, test, type Page } from "@playwright/test";
import { navBottom, settleOnSection, settleScroll } from "./helpers";
import { m, navLinks } from "./strings";

const isPhone = (name: string) => name === "phone";

async function headingBelowNav(page: Page, id: string) {
  const top = await page.evaluate((target) => {
    const section = document.getElementById(target)!;
    const heading = section.querySelector("h1, h2, h3") ?? section;
    return heading.getBoundingClientRect().top;
  }, id);
  expect(top).toBeGreaterThanOrEqual((await navBottom(page)) - 1);
}

test("LND-R05 the sticky nav shows the logo, section links, Login and Get Started with their targets", async ({ page }, testInfo) => {
  test.skip(isPhone(testInfo.project.name), "the desktop nav starts at 768 px");
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: m.home })).toHaveAttribute("href", "#top");
  for (const link of navLinks) {
    await expect(nav.getByRole("link", { name: link.name, exact: true })).toHaveAttribute("href", link.href);
  }
  await expect(nav.getByRole("link", { name: m.login })).toHaveAttribute("href", "/sign-in");
  await expect(nav.getByRole("link", { name: m.getStarted })).toHaveAttribute("href", "/sign-up");
  await expect(nav.getByRole("button", { name: m.toDark })).toBeVisible();

  // It stays at the top while scrolling
  await page.evaluate(() => window.scrollTo(0, 2000));
  await expect.poll(() => page.evaluate(() => document.querySelector("header")!.getBoundingClientRect().top)).toBe(0);
  await expect(nav.getByRole("link", { name: m.getStarted })).toBeInViewport();
});

test("LND-R06 the skip link is reached first and moves focus to main", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: m.skip });
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
  await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe("main");
});

test("LND-R07 below 768 px the bar shows logo, Get Started and the menu, and the panel holds the links", async ({ page }, testInfo) => {
  test.skip(!isPhone(testInfo.project.name), "phone only");
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: m.home })).toBeVisible();
  await expect(nav.getByRole("link", { name: m.getStarted })).toBeVisible();
  await expect(nav.getByRole("button", { name: m.openMenu })).toBeVisible();
  for (const link of navLinks) await expect(nav.getByRole("link", { name: link.name, exact: true })).toBeHidden();
  await expect(nav.getByRole("link", { name: m.login })).toBeHidden();

  await nav.getByRole("button", { name: m.openMenu }).click();
  const panel = page.getByRole("dialog", { name: m.menuTitle });
  await expect(panel).toBeVisible();
  for (const link of navLinks) await expect(panel.getByRole("link", { name: link.name, exact: true })).toBeVisible();
  await expect(panel.getByRole("link", { name: m.login })).toHaveAttribute("href", "/sign-in");
  await expect(panel.getByRole("button", { name: m.toDark })).toBeVisible();
  await panel.getByRole("button", { name: m.closeMenu }).click();
  await expect(panel).toBeHidden();
});

test("LND-R08 an in-page link scrolls smoothly and the heading ends below the nav", async ({ page }) => {
  await page.goto("/");
  // Record the scroll position on every frame, to tell a smooth scroll from a jump
  const frames = page.evaluate(
    () =>
      new Promise<number[]>((resolve) => {
        const positions: number[] = [];
        const start = performance.now();
        const tick = () => {
          positions.push(window.scrollY);
          if (performance.now() - start < 1200) requestAnimationFrame(tick);
          else resolve(positions);
        };
        requestAnimationFrame(tick);
      }),
  );
  await page.getByRole("link", { name: "See how it works" }).click();
  const positions = await frames;
  const final = positions[positions.length - 1];
  expect(final).toBeGreaterThan(0);
  expect(positions.some((y) => y > 0 && y < final)).toBe(true);
  await settleScroll(page);
  await headingBelowNav(page, "features");
});

test("LND-R09 an in-page jump updates the hash", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "See how it works" }).click();
  expect(new URL(page.url()).hash).toBe("#features");
});

test("LND-R10 /#roles opens on the roles section below the nav", async ({ page }) => {
  await page.goto("/#roles");
  await settleOnSection(page, "roles");
  await headingBelowNav(page, "roles");
  const roles = page.locator("#roles");
  await expect(roles).toBeInViewport();
  expect(await roles.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  await expect(page.getByRole("heading", { name: /One business, many branches/ })).toBeVisible();
});

test("LND-E08 choosing a link closes the menu and scrolls to the section", async ({ page }, testInfo) => {
  test.skip(!isPhone(testInfo.project.name), "phone only");
  await page.goto("/");
  await page.getByRole("button", { name: m.openMenu }).click();
  const panel = page.getByRole("dialog", { name: m.menuTitle });
  await panel.getByRole("link", { name: "Features", exact: true }).click();
  await expect(panel).toBeHidden();
  await expect.poll(() => new URL(page.url()).hash).toBe("#features");
  await settleScroll(page);
  await headingBelowNav(page, "features");
});

test("LND-E09 widening past 768 px closes the menu", async ({ page }, testInfo) => {
  test.skip(isPhone(testInfo.project.name), "resizes a desktop window");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: m.openMenu }).click();
  const panel = page.getByRole("dialog", { name: m.menuTitle });
  await expect(panel).toBeVisible();
  await page.setViewportSize({ width: 1024, height: 800 });
  await expect(panel).toBeHidden();
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Features", exact: true })).toBeVisible();
});

test("LND-E10 an unknown hash opens at the top with no error", async ({ page }) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await page.goto("/#nope");
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(errors).toEqual([]);
});

test("LND-E12 the keyboard reaches the skip link first, tabs in visual order with visible focus, and the menu traps and returns focus", async ({ page }, testInfo) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: m.skip })).toBeFocused();

  // Tab order follows the page from top to bottom, and every stop shows a focus ring
  const stops: { top: number; ring: boolean; footer: boolean }[] = [];
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      if (el === document.body) return null;
      const style = getComputedStyle(el);
      const ring = style.boxShadow.split(/,(?![^(]*\))/).some((part) => !/^\s*rgba\(0, 0, 0, 0\)/.test(part) && part.trim() !== "none");
      return {
        top: el.getBoundingClientRect().top + window.scrollY,
        ring: ring || style.outlineStyle !== "none" || style.textDecorationLine === "underline",
        footer: !!el.closest("footer"),
      };
    });
    if (!stop) break; // focus has left the page
    stops.push(stop);
  }
  expect(stops.length).toBeGreaterThan(10);
  for (const stop of stops) expect(stop.ring).toBe(true);
  // Down the page (footer columns run top to bottom one after another, so they're left out)
  const tops = stops.filter((s) => !s.footer).map((s) => Math.round(s.top / 100));
  expect(tops).toEqual([...tops].sort((a, b) => a - b));

  if (isPhone(testInfo.project.name)) {
    await page.goto("/");
    const trigger = page.getByRole("button", { name: m.openMenu });
    await trigger.focus();
    await page.keyboard.press("Enter");
    const panel = page.getByRole("dialog", { name: m.menuTitle });
    await expect(panel).toBeVisible();
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press("Tab");
      await page.waitForTimeout(100);
      expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(trigger).toBeFocused();
  }
});

test("LND-E13 back returns through each previous jump", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "See how it works" }).click();
  await settleScroll(page);
  await page.locator('footer a[href="#integrations"]').click();
  await settleScroll(page);
  await page.locator('footer a[href="#guides"]').click();
  await settleScroll(page);
  expect(new URL(page.url()).hash).toBe("#guides");
  // Each step back returns to the previous section, and the app router leaves hash history alone
  await page.goBack();
  expect(new URL(page.url()).hash).toBe("#integrations");
  await page.goBack();
  expect(new URL(page.url()).hash).toBe("#features");
  await page.goBack();
  expect(new URL(page.url()).hash).toBe("");
  expect(new URL(page.url()).pathname).toBe("/");
});

// LND-E16 describes the links before the authentication screens exist (the 404 page). The
// screens are built now, so the same links open them.
test("LND-E16 Get Started and Login lead to the sign-up and sign-in screens now that they exist", async ({ page }) => {
  for (const [path, title] of [
    ["/sign-up", "Create account · CamFinSight"],
    ["/sign-in", "Sign in · CamFinSight"],
  ]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(title);
  }
  await page.goto("/");
  await page.getByRole("link", { name: m.getStarted }).first().click();
  await expect(page).toHaveURL(/\/sign-up$/);
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
});

test("LND-E19 prefetching the missing routes shows no failure", async ({ page }) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await page.goto("/");
  await page.waitForTimeout(1500);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(errors).toEqual([]);
});

test("LND-E21 a wrongly cased or slashed hash opens at the top", async ({ page }) => {
  for (const hash of ["#TOP", "#features/"]) {
    await page.goto(`/${hash}`);
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => window.scrollY), hash).toBe(0);
  }
});
