import { expect, test, type Page } from "@playwright/test";
import { average, backgroundRgb, settleOnSection } from "./helpers";
import { m } from "./strings";

const isDark = (page: Page) => page.evaluate(() => document.documentElement.classList.contains("dark"));

// The toggle sits in the bar from 768 px and in the menu panel below
async function toggleTheme(page: Page, name: string) {
  const isPhone = (page.viewportSize()?.width ?? 1440) < 768;
  if (isPhone) {
    await page.getByRole("button", { name: m.openMenu }).click();
    const panel = page.getByRole("dialog");
    await panel.getByRole("button", { name }).click();
    await panel.getByRole("button", { name: m.closeMenu }).click();
    await expect(panel).toBeHidden();
  } else {
    await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name }).click();
  }
}

test.describe("light system theme", () => {
  test.use({ colorScheme: "light" });

  test("LND-E24 a stored dark choice shows dark from the first paint", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("theme", "dark");
      requestAnimationFrame(() => {
        (window as unknown as { __firstFrame: string }).__firstFrame = document.documentElement.className;
      });
    });
    await page.goto("/");
    const firstFrame = await page.evaluate(() => (window as unknown as { __firstFrame: string }).__firstFrame);
    expect(firstFrame).toContain("dark");
  });

  test("LND-R34 the toggle switches theme, is remembered on the next visit, and follows the system with no stored choice", async ({ page }) => {
    await page.goto("/");
    await expect.poll(() => isDark(page)).toBe(false);
    await toggleTheme(page, m.toDark);
    await expect.poll(() => isDark(page)).toBe(true);
    await expect.poll(() => page.evaluate(() => localStorage.getItem("theme"))).toBe("dark");
    // The label switches with the theme
    await page.reload();
    await expect.poll(() => isDark(page)).toBe(true);
    await toggleTheme(page, m.toLight);
    await expect.poll(() => isDark(page)).toBe(false);
    await expect.poll(() => page.evaluate(() => localStorage.getItem("theme"))).toBe("light");

    // With nothing stored the page follows the system
    await page.evaluate(() => localStorage.clear());
    await page.emulateMedia({ colorScheme: "dark" });
    await page.reload();
    await expect.poll(() => isDark(page)).toBe(true);
  });

  test("LND-R29 the light and dark tokens apply to the page", async ({ page }) => {
    await page.goto("/");
    const light = average(await backgroundRgb(page));
    expect(light).toBeGreaterThan(200);
    await toggleTheme(page, m.toDark);
    await expect.poll(async () => average(await backgroundRgb(page))).toBeLessThan(60);
    // Text stays readable: the foreground flips the other way
    const foreground = await page.evaluate(() => {
      const context = document.createElement("canvas").getContext("2d")!;
      context.fillStyle = getComputedStyle(document.body).color;
      context.fillRect(0, 0, 1, 1);
      return Array.from(context.getImageData(0, 0, 1, 1).data).slice(0, 3);
    });
    expect(average(foreground)).toBeGreaterThan(200);
  });

  test("LND-E06 a system theme change updates the page unless a choice is stored", async ({ page }) => {
    await page.goto("/");
    await page.emulateMedia({ colorScheme: "dark" });
    await expect.poll(() => isDark(page)).toBe(true);
    await page.emulateMedia({ colorScheme: "light" });
    await expect.poll(() => isDark(page)).toBe(false);

    // A stored choice wins over the system setting
    await toggleTheme(page, m.toDark);
    await expect.poll(() => isDark(page)).toBe(true);
    await page.emulateMedia({ colorScheme: "dark" });
    await page.emulateMedia({ colorScheme: "light" });
    await page.waitForTimeout(300);
    await expect.poll(() => isDark(page)).toBe(true);
  });

  test("LND-E23 switching theme on /#roles keeps the section in view", async ({ page }) => {
    await page.goto("/#roles");
    await settleOnSection(page, "roles");
    const top = () => page.locator("#roles").evaluate((el) => el.getBoundingClientRect().top);
    const before = await top();
    await toggleTheme(page, m.toDark);
    await page.waitForTimeout(300);
    expect(Math.abs((await top()) - before)).toBeLessThanOrEqual(1);
    await expect(page.locator("#roles")).toBeInViewport();
  });
});

// ---- The switch circle (LND-R41, LND-D45) ----------------------------------------

type CountingWindow = Window & { __viewTransitions: number };

// Counts every call to document.startViewTransition
async function countViewTransitions(page: Page) {
  await page.addInitScript(() => {
    (window as unknown as CountingWindow).__viewTransitions = 0;
    const original = document.startViewTransition?.bind(document);
    if (original) {
      document.startViewTransition = ((...args: Parameters<typeof original>) => {
        (window as unknown as CountingWindow).__viewTransitions++;
        return original(...args);
      }) as typeof document.startViewTransition;
    }
  });
}
const viewTransitions = (page: Page) => page.evaluate(() => (window as unknown as CountingWindow).__viewTransitions);

// The toggle's button, in the bar (desktop) or in the open menu panel (phone)
async function visibleToggle(page: Page, name: string) {
  const isPhone = (page.viewportSize()?.width ?? 1440) < 768;
  if (isPhone) {
    await page.getByRole("button", { name: m.openMenu }).click();
    await page.waitForTimeout(500); // the panel slides in
    return page.getByRole("dialog").getByRole("button", { name });
  }
  return page.getByRole("navigation", { name: "Main" }).getByRole("button", { name });
}

const centre = async (locator: ReturnType<Page["locator"]>) => {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

test.describe("theme circle", () => {
  test.use({ colorScheme: "light" });

  test("LND-R41 the toggle reveals the new theme as a circle from its centre within 0.6 s, keeping scroll, hash and focus", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "phone", "desktop only");
    await page.goto("/#features");
    await settleOnSection(page, "features");
    const scrollBefore = await page.evaluate(() => window.scrollY);
    const toggle = await visibleToggle(page, m.toDark);
    const from = await centre(toggle);
    await toggle.click();

    // During: the new snapshot animates a clip-path circle that starts at 0 at the toggle's centre
    const handle = await page.waitForFunction(() => {
      const animation = document.documentElement
        .getAnimations({ subtree: true })
        .find((a) => (a.effect as KeyframeEffect | null)?.pseudoElement === "::view-transition-new(root)");
      if (!animation) return null;
      const effect = animation.effect as KeyframeEffect;
      return {
        name: (animation as CSSAnimation).animationName,
        duration: Number(effect.getTiming().duration),
        clipPaths: effect.getKeyframes().map((frame) => String(frame.clipPath)),
      };
    }, undefined, { polling: 16, timeout: 3000 });
    const animation = (await handle.jsonValue())!;
    expect(animation.name).toBe("theme-reveal");
    expect(animation.duration).toBeLessThanOrEqual(600);
    const parse = (value: string) => {
      const match = value.match(/circle\(([\d.]+)(?:px)? at ([\d.]+)px ([\d.]+)px\)/);
      expect(match, value).not.toBeNull();
      return { r: Number(match![1]), x: Number(match![2]), y: Number(match![3]) };
    };
    const start = parse(animation.clipPaths[0]);
    const end = parse(animation.clipPaths[animation.clipPaths.length - 1]);
    expect(start.r).toBe(0);
    for (const point of [start, end]) {
      expect(Math.abs(point.x - from.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(point.y - from.y)).toBeLessThanOrEqual(1);
    }
    // It grows to the farthest corner of the viewport
    const viewport = page.viewportSize()!;
    const farthest = Math.hypot(Math.max(from.x, viewport.width - from.x), Math.max(from.y, viewport.height - from.y));
    expect(Math.abs(end.r - farthest)).toBeLessThanOrEqual(1);

    // After: the theme has switched, and scroll, hash and focus are untouched
    await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains("theme-switching"))).toBe(false);
    await expect.poll(() => isDark(page)).toBe(true);
    expect(Math.abs((await page.evaluate(() => window.scrollY)) - scrollBefore)).toBeLessThanOrEqual(1);
    expect(new URL(page.url()).hash).toBe("#features");
    expect(await page.evaluate(() => document.activeElement?.closest("button")?.textContent)).toContain(m.toLight);
  });

  test("LND-E29 the phone-panel toggle grows its circle from its own centre", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "phone", "phone only");
    await page.goto("/");
    const toggle = await visibleToggle(page, m.toDark);
    const from = await centre(toggle);
    await toggle.click();
    await expect.poll(() => isDark(page)).toBe(true);
    const vars = await page.evaluate(() => {
      const style = document.documentElement.style;
      return { x: parseFloat(style.getPropertyValue("--theme-x")), y: parseFloat(style.getPropertyValue("--theme-y")) };
    });
    expect(Math.abs(vars.x - from.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(vars.y - from.y)).toBeLessThanOrEqual(1);
  });

  test("LND-E30 a system theme change with nothing stored switches instantly with no circle", async ({ page }) => {
    await countViewTransitions(page);
    await page.goto("/");
    await page.emulateMedia({ colorScheme: "dark" });
    await expect.poll(() => isDark(page)).toBe(true);
    await page.emulateMedia({ colorScheme: "light" });
    await expect.poll(() => isDark(page)).toBe(false);
    expect(await viewTransitions(page)).toBe(0);
  });

  test("LND-E28 without View Transitions the toggle switches instantly with no error", async ({ page }) => {
    const errors: Error[] = [];
    page.on("pageerror", (error) => errors.push(error));
    await page.addInitScript(() => {
      delete (Document.prototype as unknown as Record<string, unknown>).startViewTransition;
      delete (document as unknown as Record<string, unknown>).startViewTransition;
    });
    await page.goto("/");
    expect(await page.evaluate(() => typeof document.startViewTransition)).toBe("undefined");
    const toggle = await visibleToggle(page, m.toDark);
    await toggle.click();
    await expect.poll(() => isDark(page)).toBe(true);
    expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("dark");
    expect(errors).toEqual([]);
  });

  test("LND-E31 a second keyboard press mid-circle ends in the last press's theme with no flicker", async ({ page }) => {
    await page.goto("/");
    const toggle = await visibleToggle(page, m.toDark);
    await toggle.focus();
    await page.evaluate(() => {
      const w = window as unknown as { __classChanges: boolean[] };
      w.__classChanges = [];
      const root = document.documentElement;
      let last = root.classList.contains("dark");
      new MutationObserver(() => {
        const now = root.classList.contains("dark");
        if (now !== last) w.__classChanges.push(now);
        last = now;
      }).observe(root, { attributes: true, attributeFilter: ["class"] });
    });
    await page.keyboard.press("Enter");
    await page.waitForTimeout(100);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(900);
    // dark, then light again: exactly two changes, ending on the second press's theme
    expect(await page.evaluate(() => (window as unknown as { __classChanges: boolean[] }).__classChanges)).toEqual([true, false]);
    expect(await isDark(page)).toBe(false);
    expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("light");
    // No view-transition animation is left, and the switch class is gone
    expect(
      await page.evaluate(
        () => document.documentElement.getAnimations({ subtree: true }).filter((a) => (a.effect as KeyframeEffect | null)?.pseudoElement).length,
      ),
    ).toBe(0);
    expect(await page.evaluate(() => document.documentElement.classList.contains("theme-switching"))).toBe(false);
  });
});

test.describe("theme circle with reduced motion", () => {
  test.use({ colorScheme: "light", reducedMotion: "reduce" });

  test("LND-E27 with reduced motion the toggle switches instantly with no circle", async ({ page }) => {
    await countViewTransitions(page);
    await page.goto("/");
    const toggle = await visibleToggle(page, m.toDark);
    await toggle.click();
    await expect.poll(() => isDark(page)).toBe(true);
    expect(await viewTransitions(page)).toBe(0);
    expect(await page.evaluate(() => document.documentElement.classList.contains("theme-switching"))).toBe(false);
  });
});
