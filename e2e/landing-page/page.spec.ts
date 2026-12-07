import { expect, test } from "@playwright/test";
import { allCopy, m, sectionIds, testimonial } from "./strings";

test("LND-R01 shows the landing page without a session", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  expect(new URL(page.url()).pathname).toBe("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Keep your books, know your cash, plan what comes next",
  );
  await expect(page.getByRole("link", { name: "Get Started" }).first()).toBeVisible();
});

test("LND-R03 shows the sections in order with their anchor ids", async ({ page }) => {
  await page.goto("/");
  const ids = await page.evaluate(() =>
    Array.from(document.querySelectorAll("main > section[id]")).map((section) => section.id),
  );
  expect(ids).toEqual([...sectionIds]);
  // top is the hero; each later section follows its predecessor in the page
  const tops = await page.evaluate((all) => all.map((id) => document.getElementById(id)!.getBoundingClientRect().top), [
    ...sectionIds,
  ]);
  expect([...tops].sort((a, b) => a - b)).toEqual(tops);
});

test("LND-R04 every visible text and alt is §6 copy and every §6 string appears", async ({ page }, testInfo) => {
  await page.goto("/");
  const isPhone = testInfo.project.name === "phone";
  if (isPhone) {
    // The menu panel's strings only exist while it is open
    await page.getByRole("button", { name: m.openMenu }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
  }

  const { texts, alts, labels, haystack } = await page.evaluate(() => {
    const texts: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      const tag = node.parentElement?.tagName;
      if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT") continue;
      const text = (node.textContent ?? "").replace(/\s+/g, " ").trim();
      if (text) texts.push(text);
    }
    const alts = Array.from(document.querySelectorAll("img")).map((img) => img.getAttribute("alt") ?? "");
    const labels = Array.from(document.querySelectorAll("[aria-label]")).map((el) => el.getAttribute("aria-label")!);
    const haystack = (document.body.textContent ?? "").replace(/\s+/g, " ");
    return { texts, alts, labels, haystack };
  });

  // The menu panel's strings only exist on a phone, while it is open
  const known = allCopy
    .filter((s) => isPhone || (s !== m.closeMenu && s !== m.menuTitle))
    .map((s) => s.replace(/\s+/g, " "));
  // Headings and the proof line reach the page as pieces of one whole sentence
  for (const text of texts) {
    expect(known.some((s) => s.includes(text)), `unexpected text: "${text}"`).toBe(true);
  }
  const knownAlts = [m.heroAlt, m.receiptAlt, m.cashAlt, m.advisorAlt, m.phonesAlt, ""];
  for (const alt of alts) expect(knownAlts, `unexpected alt: "${alt}"`).toContain(alt);
  for (const label of labels) {
    expect([
      m.home, m.openMenu, m.closeMenu, m.phonesAlt, "Main", "Footer", "Menu",
      testimonial.label, testimonial.previous, testimonial.next, ...testimonial.show, testimonial.pause, testimonial.play,
    ], `unexpected label: "${label}"`).toContain(label);
  }

  const seen = `${haystack}\n${alts.join("\n")}\n${labels.join("\n")}`;
  for (const s of known) {
    expect(seen.includes(s), `missing copy: "${s}"`).toBe(true);
  }
});

test("LND-R33 no API request while loading or in use", async ({ page }) => {
  const stray: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.origin !== "http://localhost:3100") {
      stray.push(`other origin: ${request.url()}`);
      return;
    }
    const type = request.resourceType();
    const path = url.pathname;
    const allowedPath =
      path === "/" ||
      path.startsWith("/_next/static/") ||
      path.startsWith("/_next/image") ||
      path.startsWith("/landing/") ||
      path === "/favicon.ico" ||
      path === "/sign-in" ||
      path === "/sign-up";
    // The only fetches allowed are prefetches of the two link targets
    if (type === "fetch" || type === "xhr") {
      if (path !== "/sign-in" && path !== "/sign-up") stray.push(`${type}: ${request.url()}`);
    } else if (!allowedPath) {
      stray.push(`${type}: ${request.url()}`);
    }
  });

  await page.goto("/");
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 600) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
  });
  await page.getByRole("link", { name: "See how it works" }).click();
  await page.waitForTimeout(500);
  expect(stray).toEqual([]);
});
