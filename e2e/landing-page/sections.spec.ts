import { expect, test, type Page } from "@playwright/test";
import { cta, features, footer, guides, hero, integrations, m, onYourPhone, roles, testimonial } from "./strings";

const isPhone = (name: string) => name === "phone";

test("LND-R11 the hero shows its badge, headline, subhead, buttons, proof line, image and floating cards", async ({ page }, testInfo) => {
  await page.goto("/");
  const section = page.locator("#top");
  await expect(section.getByText(hero.badge, { exact: true })).toBeVisible();
  await expect(section.getByText(hero.badgeText)).toBeVisible();
  const h1 = section.getByRole("heading", { level: 1 });
  await expect(h1).toHaveText(hero.headline);
  // The last part of the headline is in the muted color
  const colors = await h1.evaluate((el, muted) => {
    const span = Array.from(el.querySelectorAll("span")).find((s) => s.textContent === muted)!;
    return [getComputedStyle(el).color, getComputedStyle(span).color];
  }, hero.headlineMuted);
  expect(colors[0]).not.toBe(colors[1]);
  await expect(section.getByText(hero.subhead)).toBeVisible();
  await expect(section.getByRole("link", { name: m.getStarted })).toBeVisible();
  await expect(section.getByRole("link", { name: hero.secondary })).toBeVisible();
  await expect(section.getByText(hero.proof)).toBeVisible();
  await expect(section.locator("strong")).toHaveText(hero.proofStrong);
  await expect(section.getByRole("img", { name: m.heroAlt })).toBeVisible();
  // No avatars in the proof line
  expect(await section.locator("p", { hasText: hero.proof }).locator("img, svg").count()).toBe(0);
  if (!isPhone(testInfo.project.name)) {
    const cards = section.locator("[data-float]");
    await expect(cards).toHaveCount(3);
    await expect(cards.nth(0)).toContainText("Monthly revenue");
    await expect(cards.nth(0)).toContainText("$48.9K");
    await expect(cards.nth(0)).toContainText("+12.5%");
    await expect(cards.nth(1)).toContainText("Cash runway");
    await expect(cards.nth(1)).toContainText("74 days");
    await expect(cards.nth(2)).toContainText("Reconciliation signed off");
    for (let i = 0; i < 3; i++) await expect(cards.nth(i)).toBeVisible();
  }
});

test("LND-R44 at 1440x900 the hero copy and both buttons are fully visible with the phone 332 px wide and preloaded, and at 320 px it never overflows", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.waitForTimeout(1300); // the entrance has finished
  const hero = await page.evaluate(() => {
    const inView = (el: Element) => {
      const rect = el.getBoundingClientRect();
      return rect.top >= 0 && rect.bottom <= window.innerHeight && rect.left >= 0 && rect.right <= window.innerWidth;
    };
    const section = document.getElementById("top")!;
    const phone = section.querySelector("[data-illustration] img") as HTMLImageElement;
    const preload = document.querySelector('link[rel="preload"][as="image"]');
    return {
      h1: inView(section.querySelector("h1")!),
      subhead: inView(Array.from(section.querySelectorAll("p")).find((p) => p.textContent?.startsWith("CamFinSight helps"))!),
      buttons: Array.from(section.querySelectorAll("a")).filter((a) => a.getAttribute("href") !== null).map(inView),
      phoneWidth: phone.getBoundingClientRect().width,
      attributes: [phone.getAttribute("width"), phone.getAttribute("height")],
      preload: (preload?.getAttribute("imagesrcset") ?? "") + (preload?.getAttribute("href") ?? ""),
    };
  });
  expect(hero.h1).toBe(true);
  expect(hero.subhead).toBe(true);
  expect(hero.buttons).toEqual([true, true]);
  expect(Math.abs(hero.phoneWidth - 332)).toBeLessThanOrEqual(2);
  expect(hero.attributes).toEqual(["984", "1530"]);
  expect(hero.preload).toContain("hero-phone");

  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  const small = await page.evaluate(() => ({
    phoneWidth: (document.querySelector("#top [data-illustration] img") as HTMLElement).getBoundingClientRect().width,
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(small.phoneWidth).toBeLessThanOrEqual(small.clientWidth);
  expect(small.scrollWidth).toBeLessThanOrEqual(small.clientWidth);
});

test("LND-R12 the hero buttons link to /sign-up and #features", async ({ page }) => {
  await page.goto("/");
  const section = page.locator("#top");
  await expect(section.getByRole("link", { name: m.getStarted })).toHaveAttribute("href", "/sign-up");
  await expect(section.getByRole("link", { name: hero.secondary })).toHaveAttribute("href", "#features");
});

test("LND-R13 the floating cards hide below 640 px and the phone stays", async ({ page }) => {
  await page.goto("/");
  const cards = page.locator("[data-float]");
  const image = page.getByRole("img", { name: m.heroAlt });
  await page.setViewportSize({ width: 639, height: 900 });
  await expect(cards.first()).toBeHidden();
  await expect(image).toBeVisible();
  await page.setViewportSize({ width: 640, height: 900 });
  await expect(cards.first()).toBeVisible();
  await expect(cards).toHaveCount(3);
  await expect(image).toBeVisible();
});

test("LND-R14 the strip shows exactly Shopify, WeBill365 and Telegram", async ({ page }) => {
  await page.goto("/");
  const section = page.locator("#integrations");
  await expect(section.getByRole("heading", { name: integrations.title })).toBeVisible();
  const items = section.locator("li");
  await expect(items).toHaveCount(3);
  await expect(items).toHaveText(integrations.names);
});

test("LND-R15 three feature blocks with points and images alternate sides from 768 px", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto("/");
  const section = page.locator("#features");
  await expect(section.getByText(features.pill, { exact: true })).toBeVisible();
  await expect(section.getByRole("heading", { level: 2 })).toHaveText(features.heading);
  await expect(section.getByText(features.subhead)).toBeVisible();
  const blocks = section.locator("ol > li");
  await expect(blocks).toHaveCount(3);
  const sides: string[] = [];
  for (const [index, block] of features.blocks.entries()) {
    const item = blocks.nth(index);
    await expect(item.getByText(block.number, { exact: true })).toBeVisible();
    await expect(item.getByRole("heading", { level: 3 })).toHaveText(block.title);
    await expect(item.getByText(block.body)).toBeVisible();
    await expect(item.locator("ul > li")).toHaveText(block.points);
    sides.push(
      await item.evaluate((el) => {
        const text = el.querySelector("h3")!.getBoundingClientRect();
        const image = el.querySelector("img")!.getBoundingClientRect();
        return image.left > text.left ? "right" : "left";
      }),
    );
  }
  expect(sides).toEqual(["right", "left", "right"]);
  // Below 768 px the image stacks under the text
  await page.setViewportSize({ width: 600, height: 900 });
  const stacked = await blocks.first().evaluate((el) => {
    const text = el.querySelector("h3")!.getBoundingClientRect();
    const image = el.querySelector("img")!.getBoundingClientRect();
    return image.top > text.bottom;
  });
  expect(stacked).toBe(true);
});

test("LND-R16 two role cards side by side from 768 px with five points each and the owner badge", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto("/");
  const section = page.locator("#roles");
  await expect(section.getByText(roles.pill, { exact: true })).toBeVisible();
  await expect(section.getByRole("heading", { level: 2 })).toHaveText(roles.heading);
  const cards = section.locator("article");
  await expect(cards).toHaveCount(2);
  for (const [index, role] of [roles.manager, roles.owner].entries()) {
    const card = cards.nth(index);
    await expect(card.getByRole("heading", { level: 3 })).toHaveText(role.title);
    await expect(card.getByText(role.figure, { exact: true })).toBeVisible();
    await expect(card.getByText(role.label, { exact: true })).toBeVisible();
    await expect(card.getByText(role.body)).toBeVisible();
    await expect(card.locator("ul > li")).toHaveText(role.points);
  }
  await expect(cards.nth(1).getByText(roles.owner.badge, { exact: true })).toBeVisible();
  await expect(cards.nth(0).getByText(roles.owner.badge)).toHaveCount(0);
  const [first, second] = await cards.evaluateAll((els) => els.map((el) => el.getBoundingClientRect()));
  expect(second.left).toBeGreaterThan(first.left);
  expect(Math.abs(second.top - first.top)).toBeLessThan(2);
  await page.setViewportSize({ width: 700, height: 900 });
  const [a, b] = await cards.evaluateAll((els) => els.map((el) => el.getBoundingClientRect()));
  expect(b.top).toBeGreaterThan(a.bottom - 1);
});

test("LND-R17 the phone section shows its copy and image, with no download link", async ({ page }) => {
  await page.goto("/");
  const section = page.locator("#on-your-phone");
  await expect(section.getByText(onYourPhone.pill, { exact: true })).toBeVisible();
  await expect(section.getByRole("heading", { level: 2 })).toHaveText(onYourPhone.heading);
  await expect(section.getByText(onYourPhone.body)).toBeVisible();
  // The three phones are one image for screen readers: the group carries the alt (LND-M60)
  await expect(section.getByRole("img", { name: m.phonesAlt })).toBeVisible();
  await expect(section.locator("[data-phone-stage]")).toHaveAttribute("aria-label", m.phonesAlt);
  expect(await section.locator("[data-phone]").count()).toBe(3);
  expect(await section.locator("a, button").count()).toBe(0);
  expect((await section.textContent())?.toLowerCase()).not.toMatch(/download|app store|google play/);
});

test.describe("testimonial carousel", () => {
  const visibleQuote = (page: Page) => page.locator("#testimonials figure:not(.invisible) blockquote");

  test("the arrows and dots change the quote and wrap around", async ({ page }) => {
    await page.goto("/");
    const section = page.locator("#testimonials");
    const [first, second, third] = testimonial.quotes;
    await section.getByRole("button", { name: testimonial.next }).click();
    await expect(visibleQuote(page)).toHaveText(second.quote);
    await expect(section.getByText(second.name, { exact: true })).toBeVisible();
    await section.getByRole("button", { name: testimonial.show[2] }).click();
    await expect(visibleQuote(page)).toHaveText(third.quote);
    await expect(section.getByRole("button", { name: testimonial.show[2] })).toHaveAttribute("aria-current", "true");
    await section.getByRole("button", { name: testimonial.next }).click();
    await expect(visibleQuote(page)).toHaveText(first.quote);
    await section.getByRole("button", { name: testimonial.previous }).click();
    await expect(visibleQuote(page)).toHaveText(third.quote);
  });

  test("changes on its own until paused, and the height stays put", async ({ page }) => {
    await page.goto("/");
    const section = page.locator("#testimonials");
    const height = await section.evaluate((el) => el.getBoundingClientRect().height);
    await expect(visibleQuote(page)).toHaveText(testimonial.quotes[1].quote, { timeout: 8000 });
    expect(await section.evaluate((el) => el.getBoundingClientRect().height)).toBe(height);

    await section.getByRole("button", { name: testimonial.pause }).click();
    await expect(section.getByRole("button", { name: testimonial.play })).toBeVisible();
    await page.mouse.move(0, 0);
    await page.waitForTimeout(7000);
    await expect(visibleQuote(page)).toHaveText(testimonial.quotes[1].quote);
  });

  test.describe("with reduced motion", () => {
    test.use({ reducedMotion: "reduce" });
    test("stays on a quote and has no pause button, and the arrows still work", async ({ page }) => {
      await page.goto("/");
      const section = page.locator("#testimonials");
      await page.waitForTimeout(7000);
      await expect(visibleQuote(page)).toHaveText(testimonial.quotes[0].quote);
      await expect(section.getByRole("button", { name: testimonial.pause })).toHaveCount(0);
      await section.getByRole("button", { name: testimonial.next }).click();
      await expect(visibleQuote(page)).toHaveText(testimonial.quotes[1].quote);
    });
  });

  test.describe("with scripts off", () => {
    test.use({ javaScriptEnabled: false });
    test("shows the first quote and no dead controls", async ({ page }) => {
      await page.goto("/");
      await expect(visibleQuote(page)).toHaveText(testimonial.quotes[0].quote);
      await expect(page.locator("#testimonials button:visible")).toHaveCount(0);
    });
  });
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`LND-R46 the testimonials and guide cards show the sample content, and only the carousel controls take a tab stop (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/");
    const focusable = "a, button, input, select, textarea, [tabindex]";

    // The testimonials: the first quote with its name and shop, exactly;
    // the avatars are decoration
    const quote = page.locator("#testimonials");
    const [first] = testimonial.quotes;
    await expect(quote.locator("figure:not(.invisible) blockquote")).toHaveText(first.quote);
    await expect(quote.getByText(first.name, { exact: true })).toBeVisible();
    await expect(quote.getByText(first.shop, { exact: true })).toBeVisible();
    for (const { initials } of testimonial.quotes) {
      await expect(quote.locator("[aria-hidden='true']").filter({ hasText: initials })).toHaveCount(1);
    }
    expect(await quote.getByRole("heading").count()).toBe(0);
    expect(await quote.locator("a, input, select, textarea, [tabindex]:not(button)").count()).toBe(0);

    // The guides: pill, heading and body, then each card's own topic, read time, title (h3) and date
    const section = page.locator("#guides");
    await expect(section.getByText(guides.pill, { exact: true })).toBeVisible();
    await expect(section.getByRole("heading", { level: 2 })).toHaveText(guides.heading);
    await expect(section.getByText(guides.body)).toBeVisible();
    const cards = section.locator("article");
    await expect(cards).toHaveCount(3);
    for (const [index, card] of guides.cards.entries()) {
      const item = cards.nth(index);
      await expect(item.getByRole("heading", { level: 3 })).toHaveText(card[2]);
      expect((await item.innerText()).replace(/\s+/g, " ").trim()).toBe(card.join(" "));
    }
    expect(await section.locator(focusable).count()).toBe(0);

    // Each card has its cover: decorative (empty alt), with no border or background of its own
    const covers = await cards.locator("img").evaluateAll((imgs) =>
      imgs.map((img) => {
        const style = getComputedStyle(img);
        return {
          source: decodeURIComponent(img.getAttribute("src") ?? ""),
          alt: img.getAttribute("alt"),
          border: parseFloat(style.borderTopWidth),
          background: style.backgroundColor,
          radius: parseFloat(style.borderTopLeftRadius),
        };
      }),
    );
    expect(covers).toHaveLength(3);
    covers.forEach((cover, index) => {
      expect(cover.source).toContain(`/landing/guide-${index + 1}.png`);
      expect(cover.alt).toBe("");
      expect(cover.border).toBe(0);
      expect(cover.background).toBe("rgba(0, 0, 0, 0)");
      expect(cover.radius).toBe(0);
    });
  });
}

test("LND-R19 the call to action shows its button, chips and four stats at every width", async ({ page }) => {
  for (const width of [1440, 1024, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const section = page.locator("#get-started");
    await expect(section.getByRole("heading", { level: 2 })).toHaveText(cta.heading);
    await expect(section.getByText(cta.body)).toBeVisible();
    await expect(section.getByRole("link", { name: m.getStarted })).toHaveAttribute("href", "/sign-up");
    for (const chip of cta.chips) await expect(section.getByText(chip, { exact: true })).toBeVisible();
    const stats = section.locator("dl > div");
    await expect(stats).toHaveCount(4);
    for (const [index, stat] of cta.stats.entries()) {
      await expect(stats.nth(index).locator("dt")).toHaveText(stat.label);
      await expect(stats.nth(index).locator("dd")).toContainText(stat.value);
    }
  }
});

test("LND-R20 the footer shows its tagline, three link columns with their targets, copyright and Back to top", async ({ page }) => {
  await page.goto("/");
  const footerEl = page.locator("footer");
  await expect(footerEl.getByText(footer.tagline)).toBeVisible();
  const nav = footerEl.getByRole("navigation", { name: "Footer" });
  for (const column of footer.columns) {
    await expect(nav.getByRole("heading", { name: column.title, exact: true })).toBeVisible();
    for (const link of column.links) {
      await expect(nav.getByRole("link", { name: link.name, exact: true }).first()).toBeVisible();
      await expect(nav.locator(`a[href="${link.href}"]`, { hasText: link.name })).toHaveCount(1);
    }
  }
  await expect(footerEl.getByText(footer.copyright)).toBeVisible();
  await expect(footerEl.getByRole("link", { name: footer.backToTop })).toHaveAttribute("href", "#top");
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`LND-R42 the footer ends with the faint CamFinSight wordmark, hidden from screen readers, at 10% opacity or less and dropped in print (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/");
    const footerEl = page.locator("footer");

    // The last child of the footer: a decorative SVG with the word "CamFinSight"
    const svg = await footerEl.evaluate((el) => {
      const last = el.lastElementChild!.querySelector("svg")!;
      const text = last.querySelector("text");
      const style = text ? getComputedStyle(text) : null;
      // The fill's own alpha, read through a canvas, since colors can be oklch()
      const context = document.createElement("canvas").getContext("2d")!;
      context.fillStyle = style?.fill ?? "transparent";
      context.clearRect(0, 0, 1, 1);
      context.fillRect(0, 0, 1, 1);
      context.fillStyle = getComputedStyle(document.body).color;
      const foreground = getComputedStyle(document.body).color;
      return {
        tag: last.tagName.toLowerCase(),
        ariaHidden: last.getAttribute("aria-hidden"),
        text: text?.textContent,
        fill: style?.fill,
        foreground,
        fillOpacity: parseFloat(style?.fillOpacity ?? "1"),
        alpha: context.getImageData(0, 0, 1, 1).data[3] / 255,
      };
    });
    expect(svg.tag).toBe("svg"); // inside the footer's last child, the wordmark box
    expect(svg.ariaHidden).toBe("true");
    expect(svg.text).toBe("CamFinSight");
    expect(svg.fill).toBe(svg.foreground); // the --foreground color
    expect(svg.fillOpacity * svg.alpha).toBeGreaterThan(0);
    expect(svg.fillOpacity * svg.alpha).toBeLessThanOrEqual(0.1);

    // Hidden from screen readers: the only "CamFinSight" text node in the footer is the logo
    const snapshot = await footerEl.ariaSnapshot();
    expect(snapshot.split("\n").filter((line) => /^\s*- text: CamFinSight$/.test(line))).toHaveLength(1);

    // Dropped in print
    await page.emulateMedia({ media: "print", colorScheme });
    expect(await footerEl.locator("svg").last().evaluate((el) => getComputedStyle(el).display)).toBe("none");
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`LND-R45 a slight blur softens the bottom of the wordmark without touching the footer links, hidden from screen readers and in print (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/");
    const footerEl = page.locator("footer");
    await footerEl.scrollIntoViewIfNeeded();
    const layer = footerEl.locator("> div:last-child > div[aria-hidden='true']");
    await expect(layer).toHaveCount(1);
    const info = await layer.evaluate((el) => {
      const style = getComputedStyle(el);
      const footer = el.closest("footer")!;
      const copyright = Array.from(footer.querySelectorAll("p")).find((p) => p.textContent?.startsWith("©"))!;
      const links = Array.from(footer.querySelectorAll("a"));
      const covered = links.filter((link) => {
        const rect = link.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        return !(hit === link || link.contains(hit));
      });
      return {
        inWordmarkBox: !!el.parentElement!.querySelector("svg"),
        ariaHidden: el.getAttribute("aria-hidden"),
        backdrop: style.backdropFilter,
        pointerEvents: style.pointerEvents,
        belowCopyright: el.getBoundingClientRect().top >= copyright.getBoundingClientRect().bottom,
        linkCount: links.length,
        covered: covered.map((link) => link.textContent),
      };
    });
    expect(info.inWordmarkBox).toBe(true);
    expect(info.ariaHidden).toBe("true");
    expect(info.backdrop).toBe("blur(3px)");
    expect(info.pointerEvents).toBe("none");
    expect(info.belowCopyright).toBe(true);
    // Every footer link, and "Back to top", is what a click at its centre reaches
    expect(info.linkCount).toBe(10);
    expect(info.covered).toEqual([]);
    await page.emulateMedia({ media: "print", colorScheme });
    expect(await layer.evaluate((el) => getComputedStyle(el).display)).toBe("none");
  });
}

test("LND-R31 informative images carry the §6 alt and decorative ones are hidden", async ({ page }) => {
  await page.goto("/");
  const alts = await page.locator("[data-illustration] img").evaluateAll((imgs) => imgs.map((i) => i.getAttribute("alt")));
  expect(alts).toEqual([m.heroAlt, m.receiptAlt, m.cashAlt, m.advisorAlt]);
  // The three phones: the group has the alt, each image is decorative
  const stage = page.locator("[data-phone-stage]");
  await expect(stage).toHaveAttribute("role", "img");
  await expect(stage).toHaveAttribute("aria-label", m.phonesAlt);
  expect(await stage.locator("img").evaluateAll((imgs) => imgs.map((img) => img.getAttribute("alt")))).toEqual(["", "", ""]);
  // The logo mark is decorative: its link carries the name
  expect(await page.locator('img[alt=""]').count()).toBeGreaterThan(0);
  // Every icon is hidden from screen readers
  expect(await page.locator('svg:not([aria-hidden="true"])').count()).toBe(0);
  // The placeholder avatar is hidden
  await expect(page.locator("#testimonials [aria-hidden='true']").first()).toBeAttached();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`LND-R40 the feature illustrations are framed and the phone images are not, in both themes (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/");

    // (1) The three feature images sit in a rounded, bordered frame that stands apart from the page
    const framed = await page.locator('[data-illustration="framed"]').evaluateAll((els) =>
      els.map((el) => {
        const style = getComputedStyle(el);
        return {
          inFeatures: !!el.closest("#features"),
          border: parseFloat(style.borderTopWidth),
          radius: parseFloat(style.borderTopLeftRadius),
          borderColor: style.borderTopColor,
          page: getComputedStyle(document.body).backgroundColor,
        };
      }),
    );
    expect(framed).toHaveLength(3);
    for (const frame of framed) {
      expect(frame.inFeatures).toBe(true);
      expect(frame.border).toBeGreaterThanOrEqual(1);
      expect(frame.radius).toBeGreaterThanOrEqual(8);
      expect(frame.borderColor).not.toBe(frame.page);
    }

    // (2) The hero phone and the three phones, and everything around them up to their
    // section, have no border, no shadow, no background and no radius
    const bare = await page.locator('[data-illustration="bare"] img, [data-phone]').evaluateAll((imgs) =>
      imgs.map((img) => {
        const section = img.closest("section")!;
        const chain: Element[] = [];
        for (let el: Element | null = img; el; el = el === section ? null : el.parentElement) chain.push(el);
        return {
          section: section.id,
          offenders: chain
            .map((el) => {
              const style = getComputedStyle(el);
              const sides = ["Top", "Right", "Bottom", "Left"] as const;
              const borders = sides.map((side) => parseFloat(style[`border${side}Width` as "borderTopWidth"]));
              return {
                el: `${el.tagName.toLowerCase()}.${el.className.toString().slice(0, 40)}`,
                border: Math.max(...borders),
                shadow: style.boxShadow,
                background: style.backgroundColor,
                backgroundImage: style.backgroundImage,
                radius: parseFloat(style.borderTopLeftRadius),
              };
            })
            .filter(
              (info) =>
                info.border > 0 ||
                info.shadow !== "none" ||
                info.background !== "rgba(0, 0, 0, 0)" ||
                info.backgroundImage !== "none" ||
                info.radius > 0,
            ),
        };
      }),
    );
    // The hero phone, then the three phones of "On your phone"
    expect(bare.map((b) => b.section)).toEqual(["top", "on-your-phone", "on-your-phone", "on-your-phone"]);
    for (const image of bare) expect(image.offenders, `#${image.section}`).toEqual([]);
  });
}

test("LND-E03 a failed image shows its alt and keeps its space", async ({ page }) => {
  await page.route(/\/_next\/image|\/landing\//, (route) => route.abort());
  await page.goto("/");
  // A framed feature image shows its alt and keeps its space
  const image = page.locator("#features img").first();
  await expect(image).toBeAttached();
  const box = await image.evaluate((img) => ({
    loaded: (img as HTMLImageElement).naturalWidth > 0,
    width: img.getBoundingClientRect().width,
    height: img.getBoundingClientRect().height,
    alt: img.getAttribute("alt"),
  }));
  expect(box.loaded).toBe(false);
  expect(box.alt).toBe(m.receiptAlt);
  expect(box.width).toBeGreaterThan(150);
  expect(box.height).toBeGreaterThan(100);

  // The three phones are decorative inside their group: nothing shows, and the stage keeps its space
  const stage = page.locator("[data-phone-stage]");
  await expect(stage).toBeAttached();
  await expect(stage).toHaveAttribute("aria-label", m.phonesAlt);
  const stageBox = await stage.evaluate((el) => ({ width: el.getBoundingClientRect().width, height: el.getBoundingClientRect().height }));
  expect(stageBox.width).toBeGreaterThan(150);
  expect(stageBox.height).toBeGreaterThan(100);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`LND-E32 a failed guide thumbnail shows nothing, keeps its space and leaves the card text readable (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    const coverHeights = () =>
      page.locator("#guides article img").evaluateAll((imgs) => imgs.map((img) => img.getBoundingClientRect().height));

    // Loaded: the height each cover has
    await page.goto("/");
    await page.locator("#guides").scrollIntoViewIfNeeded();
    await expect
      .poll(() => page.locator("#guides article img").evaluateAll((imgs) => imgs.every((img) => (img as HTMLImageElement).naturalWidth > 0)))
      .toBe(true);
    const loaded = await coverHeights();
    expect(loaded).toHaveLength(3);

    // Failed: the same height, no alt or broken-image text, and the card text still shows
    await page.route(/guide-\d\.png/, (route) => route.abort());
    await page.reload();
    await page.locator("#guides").scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    const failed = await page.locator("#guides article img").evaluateAll((imgs) =>
      imgs.map((img) => ({
        broken: (img as HTMLImageElement).naturalWidth === 0,
        height: img.getBoundingClientRect().height,
        alt: img.getAttribute("alt"),
      })),
    );
    failed.forEach((cover, index) => {
      expect(cover.broken).toBe(true);
      expect(cover.alt).toBe("");
      expect(Math.abs(cover.height - loaded[index])).toBeLessThanOrEqual(1);
    });
    const cards = page.locator("#guides article");
    for (let i = 0; i < 3; i++) {
      // Only the card's own text: nothing from the broken image
      expect((await cards.nth(i).innerText()).replace(/\s+/g, " ").trim()).toBe(guides.cards[i].join(" "));
      await expect(cards.nth(i).getByText(guides.cards[i][0], { exact: true })).toBeVisible();
      await expect(cards.nth(i).getByRole("heading", { name: guides.cards[i][2] })).toBeVisible();
    }
  });
}

test("LND-E20 the hero text shows before the images load", async ({ page }) => {
  await page.route(/\/_next\/image|\/landing\//, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    await route.continue();
  });
  await page.goto("/", { waitUntil: "commit" });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 2000 });
  const loaded = await page.evaluate(
    () => Array.from(document.images).filter((img) => img.complete && img.naturalWidth > 0 && !img.src.endsWith(".svg")).length,
  );
  expect(loaded).toBe(0);
  // Each image's space is reserved while it loads
  const heights = await page.locator("[data-illustration]").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
  for (const height of heights) expect(height).toBeGreaterThan(100);
});
