import { expect, test, type Page } from "@playwright/test";

const isPhone = (name: string) => name === "phone";

const opacityOf = (page: Page, selector: string) =>
  page.locator(selector).evaluate((el) => getComputedStyle(el).opacity);

// The text of the stat that counts to `value`
const statText = (page: Page, value: number) => page.locator(`[data-count-up="${value}"]`).first().textContent();

async function scrollInstantly(page: Page, top: number | "end") {
  await page.evaluate((target) => {
    window.scrollTo({ top: target === "end" ? document.body.scrollHeight : target, behavior: "instant" });
  }, top);
}

async function sampleStat(page: Page, value: number, durationMs: number, everyMs = 80) {
  const seen: number[] = [];
  const start = Date.now();
  while (Date.now() - start < durationMs) {
    seen.push(Number(await statText(page, value)));
    await page.waitForTimeout(everyMs);
  }
  return seen;
}

test("LND-R21 the hero entrance finishes within 1.2 s", async ({ page }) => {
  await page.goto("/");
  // Each text item uses the rise keyframes, the illustration the fade
  expect(await page.locator("#top h1").evaluate((el) => getComputedStyle(el).animationName)).toBe("landing-rise");
  expect(await page.locator("#top .landing-fade").first().evaluate((el) => getComputedStyle(el).animationName)).toBe(
    "landing-fade",
  );
  const risers = await page.locator("#top .landing-rise").count();
  expect(risers).toBe(5);
  await page.waitForTimeout(1200);
  for (const el of await page.locator("#top .landing-rise, #top .landing-fade").all()) {
    const state = await el.evaluate((node) => {
      const style = getComputedStyle(node);
      return { opacity: style.opacity, translate: style.translate };
    });
    expect(state.opacity).toBe("1");
    expect(["none", "0px", "0px 0px"]).toContain(state.translate);
  }
});

test("LND-R22 the floating cards drift at most 8 px over 4 to 6 s, out of phase", async ({ page }, testInfo) => {
  test.skip(isPhone(testInfo.project.name), "the cards are hidden on a phone");
  await page.goto("/");
  const y = () =>
    page.locator("[data-float]").evaluateAll((els) => els.map((el) => new DOMMatrix(getComputedStyle(el).transform).m42));
  const samples: number[][] = [];
  for (let t = 0; t < 7000; t += 250) {
    samples.push(await y());
    await page.waitForTimeout(250);
  }
  for (let card = 0; card < 3; card++) {
    const series = samples.map((row) => row[card]);
    expect(Math.max(...series) - Math.min(...series)).toBeLessThanOrEqual(8);
    expect(Math.max(...series) - Math.min(...series)).toBeGreaterThan(1);
  }
  // Out of phase: not all three at the same height at the same moment
  const mid = samples[16];
  expect(new Set(mid.map((v) => Math.round(v * 10))).size).toBeGreaterThan(1);
});

test("LND-R23 a section reveals once as it enters view and doesn't replay", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/motion-ready/);
  // Far below the first screen: hidden until it comes into view
  expect(await opacityOf(page, "#guides")).toBe("0");
  await scrollInstantly(page, await page.locator("#guides").evaluate((el) => el.getBoundingClientRect().top + window.scrollY - 300));
  await expect.poll(() => opacityOf(page, "#guides")).toBe("1");
  await expect(page.locator("#guides")).toHaveAttribute("data-revealed", "");
  // Its cards follow one after another, then nothing is left offset
  await expect
    .poll(() => page.locator("#guides article").evaluateAll((els) => els.every((el) => getComputedStyle(el.parentElement!).opacity === "1")))
    .toBe(true);
  // Scrolling away and back doesn't replay it
  await scrollInstantly(page, 0);
  await scrollInstantly(page, await page.locator("#guides").evaluate((el) => el.getBoundingClientRect().top + window.scrollY - 300));
  for (let i = 0; i < 5; i++) {
    expect(await opacityOf(page, "#guides")).toBe("1");
    await page.waitForTimeout(60);
  }
});

test("LND-R24 the stats count up from 0 the first time they enter view", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/motion-ready/);
  const place = (fraction: number) =>
    page.evaluate((f) => {
      const dl = document.querySelector("#get-started dl")!;
      window.scrollTo({ top: dl.getBoundingClientRect().top + window.scrollY - window.innerHeight * f, behavior: "instant" });
    }, fraction);

  // The section is on screen but the stats are still below the fold: nothing has counted
  await place(1.25);
  await page.waitForTimeout(1500);
  await expect(page.locator("#get-started")).toHaveAttribute("data-revealed", "");
  expect(Number(await statText(page, 90))).toBe(0);

  // They count up once they come into view
  await place(0.55);
  const seen = await sampleStat(page, 90, 1900, 60);
  expect(Math.min(...seen)).toBeLessThan(90);
  expect(seen[seen.length - 1]).toBe(90);
  // Whole numbers that only go up
  for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeGreaterThanOrEqual(seen[i - 1]);
  expect(seen.every(Number.isInteger)).toBe(true);
  // The screen reader value is the final one throughout
  await expect(page.locator("#get-started dl dd .sr-only").nth(2)).toHaveText("90");
});

// Per-frame samples of the three phones (forecast, home, advisor): translateY, visibility
// and where each sits against the section's lower edge
async function recordPhones(page: Page, ms: number) {
  return page.evaluate(
    ([duration]) =>
      new Promise<{ t: number; y: number[]; hidden: boolean[]; below: boolean[]; scrollWidth: number; clientWidth: number }[]>((resolve) => {
        const phones = Array.from(document.querySelectorAll<HTMLElement>("[data-phone]"));
        const section = document.getElementById("on-your-phone")!;
        const frames: unknown[] = [];
        const start = performance.now();
        const tick = () => {
          const bottom = section.getBoundingClientRect().bottom;
          frames.push({
            t: (performance.now() - start) / 1000,
            y: phones.map((p) => new DOMMatrix(getComputedStyle(p).transform).m42),
            hidden: phones.map((p) => getComputedStyle(p).visibility === "hidden"),
            // within a frame or two of its first move
            below: phones.map((p) => p.getBoundingClientRect().top >= bottom - 60),
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
          });
          if (performance.now() - start < duration) requestAnimationFrame(tick);
          else resolve(frames as never);
        };
        requestAnimationFrame(tick);
      }),
    [ms],
  );
}

test("LND-R43 the three phones rise from below the section's edge, middle first, sides within 0.2 s, all done within 1 s, clipped and only once", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/phones-ready/);
  // Not risen while the section is still far below
  expect(await page.locator("[data-phone-stage]").getAttribute("data-risen")).toBeNull();
  expect(await page.locator("#on-your-phone").evaluate((el) => getComputedStyle(el).overflow)).toMatch(/clip|hidden/);

  const recording = recordPhones(page, 2200);
  await page.evaluate(() => {
    const stage = document.querySelector("[data-phone-stage]")!;
    window.scrollTo({ top: stage.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.55, behavior: "instant" });
  });
  const frames = await recording;

  // From the first frame the phones show, they all sit below the section's lower edge
  const firstShown = frames.findIndex((f) => f.hidden.every((h) => !h));
  expect(firstShown).toBeGreaterThanOrEqual(0);
  expect(frames[firstShown].below).toEqual([true, true, true]);
  expect(frames[firstShown].y.every((y) => y > 50)).toBe(true);

  // Middle (index 1) moves first; the sides start 0.2 s or less later; all are done within 1 s
  const startOf = (index: number) => frames.find((f) => f.t >= frames[firstShown].t && f.y[index] < frames[firstShown].y[index] - 1)?.t ?? Infinity;
  const doneAt = frames.find((f) => f.t >= frames[firstShown].t && f.y.every((y) => y === 0))?.t ?? Infinity;
  const middle = startOf(1);
  const sides = [startOf(0), startOf(2)];
  expect(Number.isFinite(middle)).toBe(true);
  for (const side of sides) {
    expect(side).toBeGreaterThanOrEqual(middle);
    expect(side - middle).toBeLessThanOrEqual(0.25); // 0.15 s plus a frame or two
  }
  expect(doneAt - middle).toBeLessThanOrEqual(1.05);
  // Clipped: no sideways scroll at any frame
  expect(frames.every((f) => f.scrollWidth <= f.clientWidth)).toBe(true);

  // Once: scrolling away and back leaves them in place
  await scrollInstantly(page, 0);
  await page.waitForTimeout(200);
  const again = recordPhones(page, 600);
  await page.evaluate(() => {
    const stage = document.querySelector("[data-phone-stage]")!;
    window.scrollTo({ top: stage.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.4, behavior: "instant" });
  });
  for (const f of await again) {
    expect(f.hidden.every((h) => !h)).toBe(true);
    expect(f.y.every((y) => y === 0)).toBe(true);
  }
});

test.describe("phones in place at once", () => {
  test("LND-E34 the phones are in place at once under reduced motion, on /#on-your-phone and after a jump past", async ({ page, browser }) => {
    const inPlace = (frames: Awaited<ReturnType<typeof recordPhones>>) => {
      expect(frames.length).toBeGreaterThan(5);
      for (const f of frames) {
        expect(f.hidden.every((h) => !h)).toBe(true);
        expect(f.y.every((y) => y === 0)).toBe(true);
      }
    };

    // (1) Reduced motion: visible and untransformed from the start, the pre-state never switched on
    const reduced = await browser.newContext({ reducedMotion: "reduce", viewport: page.viewportSize() ?? undefined });
    const reducedPage = await reduced.newPage();
    await reducedPage.goto("/");
    await expect(reducedPage.locator("html")).not.toHaveClass(/phones-ready/);
    inPlace(await recordPhones(reducedPage, 400));
    await reduced.close();

    // (2) A deep link: in place on the first frame after load, with no rise
    await page.goto("/#on-your-phone");
    await expect(page.locator("[data-phone-stage]")).toHaveAttribute("data-risen", "");
    inPlace(await recordPhones(page, 1500));

    // (3) A jump to the footer and back: in place, with no rise
    await page.goto("/");
    await expect(page.locator("html")).toHaveClass(/phones-ready/);
    await scrollInstantly(page, "end");
    await page.waitForTimeout(400);
    await scrollInstantly(page, await page.locator("[data-phone-stage]").evaluate((el) => el.getBoundingClientRect().top + window.scrollY - 200));
    inPlace(await recordPhones(page, 1500));
  });
});

test("LND-R25 the nav changes look past 8 px and returns at the top", async ({ page }, testInfo) => {
  test.skip(isPhone(testInfo.project.name), "desktop only");
  await page.goto("/");
  const header = page.locator("header");
  await expect(header).not.toHaveAttribute("data-scrolled", /.*/);
  await scrollInstantly(page, 9);
  await expect(header).toHaveAttribute("data-scrolled", "");
  await expect.poll(() => header.evaluate((el) => getComputedStyle(el).borderBottomColor)).not.toBe("rgba(0, 0, 0, 0)");
  expect(await header.evaluate((el) => getComputedStyle(el).backdropFilter)).toContain("blur");
  await scrollInstantly(page, 0);
  await expect(header).not.toHaveAttribute("data-scrolled", /.*/);
});

test("LND-R28 every section entered or jumped past is fully visible", async ({ page }) => {
  await page.goto("/");
  for (const target of ["integrations", "features", "roles", "on-your-phone", "testimonials", "guides", "get-started"]) {
    await scrollInstantly(page, await page.locator(`#${target}`).evaluate((el) => el.getBoundingClientRect().top + window.scrollY - 100));
    await expect.poll(() => opacityOf(page, `#${target}`), { message: target }).toBe("1");
  }
});

test("LND-E11 after jumping to the footer every section is visible on the way back", async ({ page }) => {
  await page.goto("/");
  await scrollInstantly(page, "end");
  // Long enough for the page to have been seen at the bottom
  await page.waitForTimeout(300);
  await scrollInstantly(page, 0);
  await expect
    .poll(() =>
      page.locator("[data-reveal]").evaluateAll((els) =>
        els.every((el) => {
          const style = getComputedStyle(el);
          return style.opacity === "1" && (style.translate === "none" || style.translate === "0px");
        }),
      ),
    )
    .toBe(true);
  // No item is left faded by an inline style
  await expect
    .poll(() =>
      page
        .locator("[data-reveal-item]")
        .evaluateAll((els) => els.filter((el) => (el as HTMLElement).style.opacity !== "").length),
    )
    .toBe(0);
});

test("LND-R38 buttons and cards lift at most 4 px within 200 ms, buttons also on keyboard focus, text links change colour or underline, cards take no tab stop", async ({ page }, testInfo) => {
  test.skip(isPhone(testInfo.project.name), "desktop only");
  await page.goto("/");
  await page.waitForTimeout(1200);

  const top = (selector: string) => page.locator(selector).first().evaluate((el) => el.getBoundingClientRect().top);
  const duration = (selector: string) =>
    page.locator(selector).first().evaluate((el) => parseFloat(getComputedStyle(el).transitionDuration.split(",")[0]));

  // A button lifts on hover
  const button = "#top a[href='/sign-up']";
  const buttonRest = await top(button);
  await page.locator(button).hover();
  await page.waitForTimeout(350);
  const buttonLift = buttonRest - (await top(button));
  expect(buttonLift).toBeGreaterThan(0);
  expect(buttonLift).toBeLessThanOrEqual(4);
  expect(await duration(button)).toBeLessThanOrEqual(0.2);
  await page.mouse.move(0, 400);

  // A card lifts on hover
  await page.locator("#features ol > li").first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  const card = "#features ol > li";
  const cardRest = await top(card);
  await page.locator(card).first().hover();
  await page.waitForTimeout(350);
  const cardLift = cardRest - (await top(card));
  expect(cardLift).toBeGreaterThan(0);
  expect(cardLift).toBeLessThanOrEqual(4);
  expect(await duration(card)).toBeLessThanOrEqual(0.2);
  await page.mouse.move(0, 0);

  // A text link changes colour or underline and doesn't move
  await scrollInstantly(page, 0);
  const link = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Features", exact: true });
  const before = await link.evaluate((el) => ({ color: getComputedStyle(el).color, line: getComputedStyle(el).textDecorationLine, top: el.getBoundingClientRect().top }));
  await link.hover();
  await page.waitForTimeout(350);
  const after = await link.evaluate((el) => ({ color: getComputedStyle(el).color, line: getComputedStyle(el).textDecorationLine, top: el.getBoundingClientRect().top }));
  expect(after.color !== before.color || after.line !== before.line).toBe(true);
  expect(after.top).toBe(before.top);

  // Keyboard focus on a button shows the same lift; no card is ever a tab stop
  await page.mouse.move(0, 400);
  await page.waitForTimeout(350);
  const rest = await top(button);
  let focused = false;
  const stops: boolean[] = [];
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press("Tab");
    const state = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      return { isHeroButton: el.matches("#top a[href='/sign-up']"), inCard: !!el.closest("article, figure, #features ol > li, #guides li") };
    });
    stops.push(state.inCard);
    if (state.isHeroButton && !focused) {
      focused = true;
      await page.waitForTimeout(350);
      const lift = rest - (await top(button));
      expect(lift).toBeGreaterThan(0);
      expect(lift).toBeLessThanOrEqual(4);
    }
  }
  expect(focused).toBe(true);
  expect(stops.some(Boolean)).toBe(false);
});

test.describe("touch screen", () => {
  test.use({ hasTouch: true });

  test("LND-E14 a tap leaves no hover effect", async ({ page }, testInfo) => {
    test.skip(!isPhone(testInfo.project.name), "phone only");
    await page.goto("/");
    await page.waitForTimeout(1200);
    await page.getByRole("link", { name: "See how it works" }).tap();
    const buttonTranslate = await page.getByRole("link", { name: "See how it works" }).evaluate((el) => getComputedStyle(el).translate);
    expect(["none", "0px", "0px 0px"]).toContain(buttonTranslate);
    await page.waitForTimeout(800);
    const card = page.locator("#features ol > li").first();
    await card.scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    await card.tap();
    await page.waitForTimeout(400);
    expect(["none", "0px", "0px 0px"]).toContain(await card.evaluate((el) => getComputedStyle(el).translate));
  });
});

test("LND-E15 jumping past the stats leaves their final values", async ({ page }) => {
  // A short window, so the footer fills it and the stats are passed, never in view
  await page.setViewportSize({ width: 1440, height: 300 });
  await page.goto("/");
  await scrollInstantly(page, "end");
  for (const value of [2, 3, 90]) {
    const seen = await sampleStat(page, value, 1600, 100);
    expect(new Set(seen), `stat ${value}`).toEqual(new Set([value]));
  }
});

test("LND-E18 resizing across 640 and 768 px restarts no animation and overflows nothing", async ({ page }, testInfo) => {
  test.skip(isPhone(testInfo.project.name), "resizes a desktop window");
  await page.setViewportSize({ width: 800, height: 900 });
  await page.goto("/");
  await page.waitForTimeout(2500);
  const cardY = () => page.locator("[data-float]").first().evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m42);
  const before = await cardY();
  expect(before).toBeLessThan(-1);
  for (const width of [700, 600, 780, 800]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(100);
  }
  // The loop carried on from where it was, rather than starting again from rest
  expect(await cardY()).toBeLessThan(-1);

  // A count-up in progress keeps going, never dropping back
  await scrollInstantly(page, await page.locator("#get-started dl").evaluate((el) => el.getBoundingClientRect().top + window.scrollY - 300));
  await page.waitForTimeout(400);
  const seen: number[] = [];
  for (const width of [700, 600, 780, 800]) {
    seen.push(Number(await statText(page, 90)));
    await page.setViewportSize({ width, height: 900 });
  }
  seen.push(...(await sampleStat(page, 90, 1500, 100)));
  for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeGreaterThanOrEqual(seen[i - 1]);
  expect(seen[seen.length - 1]).toBe(90);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test("LND-E22 print shows every section with nothing faded", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/motion-ready/);
  await page.emulateMedia({ media: "print" });
  const state = await page.evaluate(() => ({
    sections: Array.from(document.querySelectorAll("[data-reveal]")).map((el) => getComputedStyle(el).opacity),
    heroAnimation: getComputedStyle(document.querySelector("#top h1")!).animationName,
    nav: getComputedStyle(document.querySelector("header")!).position,
  }));
  expect(state.sections.every((opacity) => opacity === "1")).toBe(true);
  expect(state.heroAnimation).toBe("none");
  expect(state.nav).toBe("static");
  // The stats, still waiting at 0 below the fold, show their final values in print
  for (const [value, text] of [[2, "2"], [3, "3"], [90, "90"]] as const) {
    await expect.poll(() => statText(page, value)).toBe(text);
  }
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("LND-R39 reduced motion shows everything at once, with instant lift, nav change and jumps", async ({ page }, testInfo) => {
    await page.goto("/");
    // No hero entrance
    expect(await page.locator("#top h1").evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
    // Sections are visible without scrolling to them
    await expect(page.locator("html")).not.toHaveClass(/motion-ready/);
    for (const id of ["roles", "guides", "get-started"]) expect(await opacityOf(page, `#${id}`)).toBe("1");
    // The cards stay still
    if (!isPhone(testInfo.project.name)) {
      for (let i = 0; i < 4; i++) {
        const transforms = await page.locator("[data-float]").evaluateAll((els) => els.map((el) => getComputedStyle(el).transform));
        expect(transforms.every((t) => t === "none")).toBe(true);
        await page.waitForTimeout(400);
      }
    }
    // The stats show their final values, also after scrolling to them
    await scrollInstantly(page, "end");
    const seen = await sampleStat(page, 90, 600, 100);
    expect(new Set(seen)).toEqual(new Set([90]));
    // Lift and nav transitions are instant; in-page jumps are too
    const durations = await page.evaluate(() => {
      const first = (selector: string) => getComputedStyle(document.querySelector(selector)!).transitionDuration;
      return [first("header"), first("#top a[href='/sign-up']"), first("#features ol > li")];
    });
    for (const d of durations) expect(d.split(",").every((part) => parseFloat(part) === 0)).toBe(true);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe("auto");
    // An in-page jump lands at once: no frame between the start and the target
    await scrollInstantly(page, 0);
    const frames = page.evaluate(
      () =>
        new Promise<number[]>((resolve) => {
          const positions: number[] = [];
          const start = performance.now();
          const tick = () => {
            positions.push(window.scrollY);
            if (performance.now() - start < 600) requestAnimationFrame(tick);
            else resolve(positions);
          };
          requestAnimationFrame(tick);
        }),
    );
    await page.getByRole("link", { name: "See how it works" }).click();
    const positions = await frames;
    const final = positions[positions.length - 1];
    expect(final).toBeGreaterThan(0);
    expect(positions.filter((y) => y > 0 && y < final)).toHaveLength(0);
  });

  test("LND-E02 reduced motion runs no entrance, loop or count-up", async ({ page }) => {
    await page.goto("/");
    expect(await page.locator("#top .landing-rise").first().evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
    expect(await page.locator("#top .landing-fade").first().evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
    await scrollInstantly(page, "end");
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });
});
