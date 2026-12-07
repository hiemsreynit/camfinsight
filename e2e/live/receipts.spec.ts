import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";

// Receipts against a local finance-service through the gateway (GATEWAY_URL), as the owner (All branches and one
// branch) and as a branch manager. The accounts come from the environment, never from this file:
//
//   E2E_OWNER_EMAIL / E2E_OWNER_PASSWORD        a business owner
//   E2E_MANAGER_EMAIL / E2E_MANAGER_PASSWORD    a branch manager of a branch with a cash till (USD) and a bank account (KHR)
//
//   GATEWAY_URL=http://localhost:8080 E2E_OWNER_EMAIL=… E2E_OWNER_PASSWORD=… E2E_MANAGER_EMAIL=… E2E_MANAGER_PASSWORD=… \
//     pnpm test:live e2e/live/receipts.spec.ts --project=desktop
//
// Unlike the other live tests these WRITE: each run saves, posts, reverses and discards receipts whose vendor carries a
// run id. Posted and reversed receipts can't be deleted, so they stay in the business. The tests run one after the
// other, as the same data is built up on the way. AI extract is not needed: an image AI can't read, and a PDF, are saved
// with no reading (RCT-E10). Not covered here, for QA: RCT-E33 (needs identity-service stopped) and a real AI reading.

const credentials = {
  owner: { email: process.env.E2E_OWNER_EMAIL ?? "", password: process.env.E2E_OWNER_PASSWORD ?? "" },
  manager: { email: process.env.E2E_MANAGER_EMAIL ?? "", password: process.env.E2E_MANAGER_PASSWORD ?? "" },
};
type Role = keyof typeof credentials;

test.skip(!process.env.GATEWAY_URL, "Set GATEWAY_URL to a running API Gateway to run the receipts live tests.");
test.skip(Object.values(credentials).some((account) => !account.email || !account.password), "Set E2E_OWNER_* and E2E_MANAGER_* to run the receipts live tests.");
test.describe.configure({ mode: "serial" });

const RUN = Date.now().toString(36).toUpperCase();
const vendor = (name: string) => `E2E ${name} ${RUN}`;
/** A total no other receipt of this run has: 100.00 to 8099.99 */
let seed = Date.now() % 8000;
const nextTotal = () => {
  seed += 7;
  return `${100 + (seed % 8000)}.${String((seed * 13) % 100).padStart(2, "0")}`;
};
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Phnom_Penh" });

// The seeded business "Sokha Mart" (the manager is in Toul Kork); names as the pickers show them
const TILL = "TK Cash USD";
const WALLET = "Wing Wallet USD";
const OTHER_BRANCH_TILL = "Main Cash USD";
const CATEGORY = "Other Expenses";

// One tiny image: AI can't read it, and with no AI service the extract call fails, so it is saved with no reading
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");

const RECEIPT_URL = /\/financial-records\/receipts\/[0-9a-f-]{36}$/;
const idOf = (url: string) => /receipts\/([0-9a-f-]{36})/.exec(url)![1];

async function signIn(browser: Browser, baseURL: string | undefined, role: Role = "owner", viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ baseURL, viewport });
  const page = await context.newPage();
  await page.goto("/sign-in");
  await page.locator('input[name="email"]').fill(credentials[role].email);
  await page.locator('input[name="password"]').fill(credentials[role].password);
  await page.getByRole("button", { name: /sign in/i }).last().click();
  await page.waitForURL((url) => !url.pathname.startsWith("/sign-in"), { timeout: 30_000 });
  return { context, page };
}

async function loaded(page: Page) {
  await expect(page.locator('[aria-busy="true"]').filter({ visible: true })).toHaveCount(0, { timeout: 30_000 });
}

async function choose(page: Page, field: string, option: string, exact = false) {
  await shown(page, `[data-field="${field}"]`).click();
  await page.getByRole("option", { name: option, exact }).click();
  await expect(page.getByRole("listbox")).toHaveCount(0);
}

type Fields = { vendor?: string; number?: string; date?: string; category?: string; account?: string; currency?: "USD" | "KHR"; total?: string };

async function fillForm(page: Page, fields: Fields) {
  if (fields.vendor !== undefined) await field(page, "vendor_name").fill(fields.vendor);
  if (fields.number !== undefined) await field(page, "receipt_number").fill(fields.number);
  if (fields.date !== undefined) await field(page, "receipt_date").fill(fields.date);
  if (fields.category) await choose(page, "business_category_id", fields.category);
  if (fields.account) await choose(page, "financial_account_id", fields.account);
  if (fields.currency) await choose(page, "original_currency", fields.currency, true);
  if (fields.total !== undefined) await field(page, "original_amount").fill(fields.total);
}

// The previous page of a client navigation stays in the DOM, hidden: every locator below sees what is shown only
const shown = (page: Page, selector: string) => page.locator(selector).filter({ visible: true });
const field = (page: Page, name: string) => shown(page, `input[name="${name}"]`);

const toast = (page: Page, text: string | RegExp) => page.locator('[data-slot="toast"]').filter({ hasText: text });
const saveLater = (page: Page) => page.getByRole("button", { name: "Save for later", exact: true });
const saveExpense = (page: Page) => page.getByRole("button", { name: "Save as expense", exact: true });
const status = (page: Page) => shown(page, '[data-slot="status-badge"]').first();
const history = (page: Page) => shown(page, '[data-slot="history-card"] [data-slot="history-entry"]');
const codeOf = async (page: Page) => {
  await expect(shown(page, "main")).toContainText(/RCP-\d{4}-\d+/, { timeout: 30_000 });
  return /RCP-\d{4}-\d+/.exec(await shown(page, "main").innerText())![0];
};

/** A typed-in receipt, saved for later; the page of the new receipt is open when this returns */
async function typeIn(page: Page, fields: Fields) {
  await page.goto("/financial-records/receipts/new");
  await loaded(page);
  await fillForm(page, { currency: "USD", ...fields });
  await saveLater(page).click();
  await page.waitForURL(RECEIPT_URL, { timeout: 30_000 });
  await expect(toast(page, "Receipt saved")).toBeVisible();
  // The page of the new receipt has taken the place of the form it was typed in
  await expect(page.getByRole("heading", { name: "Review receipt", level: 1 })).toBeVisible({ timeout: 30_000 });
    await loaded(page);
  return idOf(page.url());
}

/** A call to the gateway as the signed-in user: the web's own access token, read from its session cookie */
async function gateway(context: BrowserContext, path: string, init: { method?: string; data?: unknown } = {}) {
  const token = (await context.cookies()).find((cookie) => cookie.name === "lv_access")?.value;
  expect(token, "the session has no access token").toBeTruthy();
  return context.request.fetch(`${process.env.GATEWAY_URL}/api/v1${path}`, { method: init.method ?? "GET", data: init.data, headers: { Authorization: `Bearer ${token}` } });
}

/** The four cards of the list as numbers */
async function cards(page: Page) {
  await page.goto("/financial-records/receipts");
  const row = shown(page, '[data-slot="receipt-cards"]');
  await expect(row).toBeVisible({ timeout: 30_000 });
  await expect(row.locator('[data-slot="kpi-card"]')).toHaveCount(4);
  const card = async (label: string) => (await row.locator('[data-slot="kpi-card"]').filter({ hasText: label }).first().innerText());
  const sub = async (label: string) => Number(/(\d+) receipts? (?:·|to resolve|to check)/.exec(await card(label))?.[1] ?? Number.NaN);
  const value = async (label: string) => Number((await card(label)).split("\n").filter(Boolean)[1]);
  return { posted: await sub("Posted in"), duplicate: await sub("Possible duplicate"), review: await value("Needs review"), waiting: await value("Waiting to reconcile") };
}

const run = { postedId: "", postedCode: "", postedTotal: "", walletId: "", dupVendor: "", dupTotal: "" };

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "desktop", "The receipts live tests run once, on the desktop project; phone width is walked by QA.");
});

test("RCT-R01 RCT-E10 RCT-R16 RCT-R19 RCT-R33 an image AI can't read is saved with its file, reviewed by hand and posted as an expense", async ({ browser, baseURL }) => {
  test.setTimeout(180_000);
  const { context, page } = await signIn(browser, baseURL);
  const before = await cards(page);

  await page.goto("/financial-records/receipts/upload");
  await loaded(page);
  await page.locator('input[type="file"]').setInputFiles({ name: "e2e-receipt.png", mimeType: "image/png", buffer: PNG });
  await page.getByRole("button", { name: "Save receipt" }).click();
  await page.waitForURL(RECEIPT_URL, { timeout: 120_000 });
  await expect(toast(page, "Receipt saved")).toBeVisible();
  await loaded(page);

  // RCT-R01: a code RCP-{year}-{seq}; RCT-E10: kept file, empty fields, and the card that says it couldn't be read
  expect(await codeOf(page)).toMatch(/^RCP-\d{4}-\d{4,}$/);
  await expect(status(page)).toHaveText("Needs Review");
  await expect(page.getByText("We couldn't read this receipt")).toBeVisible();
  await expect(field(page, "vendor_name")).toHaveValue("");
  await expect(page.getByRole("heading", { name: "Original document" })).toBeVisible();
  await expect(page.getByText("e2e-receipt.png").first()).toBeVisible();

  run.postedTotal = nextTotal();
  const name = vendor("Posted");
  await fillForm(page, { vendor: name, number: `P-${RUN}`, date: today(), category: CATEGORY, account: TILL, currency: "USD", total: run.postedTotal });
  await saveExpense(page).click();
  await expect(toast(page, /is posted as /)).toBeVisible({ timeout: 30_000 });

  // RCT-R16 / R19: posted, read-only, with its transaction's reference and the cash till's reconciliation state
  await expect(status(page)).toHaveText("Posted", { timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Reverse expense" })).toBeVisible();
  await expect(page.getByText("Nothing to reconcile").first()).toBeVisible();
  run.postedId = idOf(page.url());
  run.postedCode = await codeOf(page);
  await expect(shown(page, "main")).toContainText(name);

  // RCT-R33: the card of posted receipts counted it
  expect((await cards(page)).posted).toBe(before.posted + 1);
  await context.close();
});

test("RCT-R02 RCT-R61 RCT-E35 RCT-E40 the bytes decide: a text file named .pdf and one over 10 MB are refused with the spec's texts, and a PDF named .jpg is saved with no reading and no 'couldn't read' card", async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  const { context, page } = await signIn(browser, baseURL, "owner");
  await page.goto("/financial-records/receipts/upload");
  await loaded(page);
  const input = shown(page, 'input[type="file"]');
  const refused = page.getByText("This file type can't be read. Upload a JPG, PNG, WebP or PDF of one receipt.");
  // RCT-R61: the name and the declared type say PDF, the bytes say text
  await input.setInputFiles({ name: "notes.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a receipt at all") });
  await expect(refused).toBeVisible();
  await expect(page.getByRole("button", { name: "Save receipt" })).toBeDisabled();
  // RCT-R02: a real PDF, one byte over 10 MB
  await input.setInputFiles({ name: "big.pdf", mimeType: "application/pdf", buffer: Buffer.concat([PDF, Buffer.alloc(10_485_761 - PDF.length, 0x20)]) });
  await expect(page.getByText("The file is larger than 10 MB.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save receipt" })).toBeDisabled();

  // RCT-E40 / E35: a PDF named .jpg is a PDF: it skips AI, is saved with its file and empty fields, and shows no "couldn't read" card
  await input.setInputFiles({ name: "e2e-receipt.jpg", mimeType: "image/jpeg", buffer: PDF });
  await expect(refused).toHaveCount(0);
  await page.getByRole("button", { name: "Save receipt" }).click();
  await page.waitForURL(RECEIPT_URL, { timeout: 60_000 });
  await expect(toast(page, "Receipt saved")).toBeVisible();
  await expect(page.getByText("e2e-receipt.jpg").first()).toBeVisible({ timeout: 30_000 });
  await expect(field(page, "vendor_name")).toHaveValue("");
  await expect(page.getByText("We couldn't read this receipt")).toHaveCount(0);
  // not posted, so it can go
  await page.getByRole("button", { name: "Discard receipt" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Discard receipt" }).click();
  await page.waitForURL(/\/financial-records\/receipts$/, { timeout: 30_000 });
  await context.close();
});

test("RCT-R16 a posted receipt can't be edited or discarded: the server's text shows as an alert and the receipt reads as posted", async ({ browser, baseURL }) => {
  const { context, page } = await signIn(browser, baseURL, "owner");
  // A stale review page: opened while unposted, posted from another page, then saved
  const id = await typeIn(page, { vendor: vendor("Stale"), date: today(), category: CATEGORY, account: TILL, total: nextTotal() });
  const other = await context.newPage();
  await other.goto(`/financial-records/receipts/${id}`);
  await loaded(other);
  await saveExpense(other).click();
  await expect(status(other)).toHaveText("Posted", { timeout: 30_000 });

  await saveLater(page).click();
  await expect(page.getByRole("alert").filter({ hasText: "This receipt is posted and can't be changed." })).toBeVisible({ timeout: 30_000 });
  await expect(status(page)).toHaveText("Posted", { timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Reverse expense" })).toBeVisible();
  await context.close();
});

test("RCT-R08 RCT-R01 a receipt typed in is saved with no file, and a save that changes nothing adds no history row (RCT-R56)", async ({ browser, baseURL }) => {
  const { context, page } = await signIn(browser, baseURL, "owner");
  const name = vendor("Typed");
  const total = nextTotal();
  await typeIn(page, { vendor: name, date: today(), total });
  expect(await codeOf(page)).toMatch(/^RCP-\d{4}-\d{4,}$/);
  await expect(status(page)).toHaveText("Needs Review");
  // RCT-R08: nothing to show but the fields; no original file, no "couldn't read" card
  await expect(page.getByText("We couldn't read this receipt")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Original document" })).toHaveCount(0);
  await expect(field(page, "vendor_name")).toHaveValue(name);
  await expect(history(page)).toHaveCount(1);

  // RCT-R56: the same values saved again: the toast, and no new row
  await saveLater(page).click();
  await expect(toast(page, "Receipt saved")).toBeVisible();
  await page.reload();
  await loaded(page);
  await expect(history(page)).toHaveCount(1);

  // a change is one row
  await field(page, "receipt_number").fill(`N-${RUN}`);
  await saveLater(page).click();
  await expect(toast(page, "Receipt saved")).toBeVisible();
  await expect(history(page)).toHaveCount(2, { timeout: 30_000 });
  await expect(history(page).first()).toContainText("Changed: Receipt number");
  await context.close();
});

test("RCT-R25 RCT-R36 RCT-R33 a duplicate is flagged, compared and marked not a duplicate (M29), and a second one is discarded (M17)", async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  const { context, page } = await signIn(browser, baseURL, "owner");
  run.dupVendor = vendor("Twin");
  run.dupTotal = nextTotal();
  const same = { vendor: run.dupVendor, date: today(), category: CATEGORY, account: TILL, total: run.dupTotal };
  const before = await cards(page);

  const first = await typeIn(page, same);
  await expect(status(page)).toHaveText("Needs Review");
  const second = await typeIn(page, same);
  await expect(status(page)).toHaveText("Possible Duplicate");
  const panel = shown(page, '[data-slot="duplicate-panel"]');
  await expect(panel).toContainText("Possible duplicate found");
  await expect(panel.getByText("Already saved", { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(panel.getByRole("link", { name: "Open matching receipt" })).toHaveAttribute("href", `/financial-records/receipts/${first}`);
  // Posting is not offered until it is decided
  await expect(saveExpense(page)).toBeDisabled();
  await expect(page.getByText("This receipt looks like an expense that is already saved.").first()).toBeVisible();

  // RCT-R33: the cards count the receipt that needs review and the possible duplicate
  const during = await cards(page);
  expect(during.review).toBe(before.review + 1);
  expect(during.duplicate).toBe(before.duplicate + 1);

  // RCT-R25: not a duplicate
  await page.goto(`/financial-records/receipts/${second}`);
  await loaded(page);
  await page.getByRole("button", { name: "Not a duplicate, continue review" }).click();
  await expect(toast(page, "Marked as not a duplicate")).toBeVisible({ timeout: 30_000 });
  await expect(status(page)).toHaveText("Needs Review", { timeout: 30_000 });
  await expect(saveExpense(page)).toBeEnabled();
  await expect(history(page).first()).toContainText("Marked as not a duplicate");
  // And once it isn't a duplicate there's nothing to mark any more: the panel is gone
  await expect(shown(page, '[data-slot="duplicate-panel"]')).toHaveCount(0);

  // RCT-R36: a third one is discarded as the same expense; M17 from the server, then it is gone
  const third = await typeIn(page, same);
  await expect(status(page)).toHaveText("Possible Duplicate");
  const code = await codeOf(page);
  await page.getByRole("button", { name: "Same expense, discard receipt" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Discard receipt" }).click();
  await expect(toast(page, `${code} from ${run.dupVendor} was removed. Nothing was counted.`)).toBeVisible({ timeout: 30_000 });
  await page.waitForURL(/\/financial-records\/receipts$/);
  await page.goto(`/financial-records/receipts/${third}`);
  await expect(page.getByText("Receipt not found.")).toBeVisible({ timeout: 30_000 });
  await context.close();
});

test("RCT-E29 an action on a receipt another page has discarded gets 'Receipt not found'", async ({ browser, baseURL }) => {
  const { context, page } = await signIn(browser, baseURL, "owner");
  const id = await typeIn(page, { vendor: vendor("Raced"), date: today(), category: CATEGORY, account: TILL, total: nextTotal() });
  const other = await context.newPage();
  await other.goto(`/financial-records/receipts/${id}`);
  await loaded(other);
  await other.getByRole("button", { name: "Discard receipt" }).click();
  await other.getByRole("dialog").getByRole("button", { name: "Discard receipt" }).click();
  await other.waitForURL(/\/financial-records\/receipts$/, { timeout: 30_000 });

  await saveLater(page).click();
  await expect(page.getByText("Receipt not found.")).toBeVisible({ timeout: 30_000 });
  await context.close();
});

test("RCT-R46 RCT-E28 a manager whose receipt matches another branch's expense sees only the warning (M27) and can resolve it", async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  const owner = await signIn(browser, baseURL, "owner");
  const name = vendor("Cross");
  const total = nextTotal();
  // The owner's receipt is in the Main branch (its till), outside the manager's branch
  const ownerId = await typeIn(owner.page, { vendor: name, date: today(), category: CATEGORY, account: OTHER_BRANCH_TILL, total });
  const manager = await signIn(browser, baseURL, "manager");
  const id = await typeIn(manager.page, { vendor: name, date: today(), category: CATEGORY, account: TILL, total });
  const page = manager.page;
  await expect(status(page)).toHaveText("Possible Duplicate");
  const panel = shown(page, '[data-slot="duplicate-panel"]');
  await expect(panel).toContainText("This receipt matches an expense already saved in another branch. Check with the owner before posting it.");
  // Nothing of the match: no card, no link, no id
  await expect(panel.getByText("Already saved", { exact: true })).toHaveCount(0);
  await expect(panel.getByRole("link")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText(ownerId);
  await expect(saveExpense(page)).toBeDisabled();

  await page.getByRole("button", { name: "Not a duplicate, continue review" }).click();
  await expect(toast(page, "Marked as not a duplicate")).toBeVisible({ timeout: 30_000 });
  await expect(status(page)).toHaveText("Needs Review", { timeout: 30_000 });

  // The manager can't open the owner's receipt by its id (RCT-E02)
  await page.goto(`/financial-records/receipts/${ownerId}`);
  await expect(page.getByText("Receipt not found.")).toBeVisible({ timeout: 30_000 });

  // discard theirs so only the owner's is left
  await page.goto(`/financial-records/receipts/${id}`);
  await loaded(page);
  await page.getByRole("button", { name: "Discard receipt" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Discard receipt" }).click();
  await page.waitForURL(/\/financial-records\/receipts$/, { timeout: 30_000 });
  await manager.context.close();
  await owner.context.close();
});

test("RCT-R38 RCT-R55 RCT-R54 RCT-E32 a posted receipt is reversed with a reason, and reversing again from a stale page says it isn't posted (M30)", async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  expect(run.postedId, "the first test posts the receipt that is reversed here").not.toBe("");
  const { context, page } = await signIn(browser, baseURL, "owner");
  await page.goto(`/financial-records/receipts/${run.postedId}`);
  await loaded(page);
  await expect(status(page)).toHaveText("Posted");
  // A second page, left on the posted receipt, goes stale
  const stale = await context.newPage();
  await stale.goto(`/financial-records/receipts/${run.postedId}`);
  await loaded(stale);
  await expect(stale.getByRole("button", { name: "Reverse expense" })).toBeVisible();

  // The reason: empty, only spaces, 501 characters, each inline; nothing leaves the dialog open on a valid one
  await page.getByRole("button", { name: "Reverse expense" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("The reversal is dated today");
  await dialog.getByRole("button", { name: "Reverse expense" }).click();
  await expect(dialog).toContainText("Enter a reason for reversing.");
  await dialog.locator("textarea").fill("     ");
  await dialog.getByRole("button", { name: "Reverse expense" }).click();
  await expect(dialog).toContainText("Enter a reason for reversing.");
  await dialog.locator("textarea").fill("x".repeat(501));
  await dialog.getByRole("button", { name: "Reverse expense" }).click();
  await expect(dialog).toContainText("The reason is at most 500 characters.");
  await dialog.locator("textarea").fill("  Entered twice by mistake  ");
  await dialog.getByRole("button", { name: "Reverse expense" }).click();

  // M18 from the server: "{code} is now Reversed. {amount} went back to {account}."
  await expect(toast(page, new RegExp(`${run.postedCode} is now Reversed\\. [\\d,]+\\.\\d{2} USD went back to ${TILL}\\.`))).toBeVisible({ timeout: 30_000 });
  await expect(status(page)).toHaveText("Reversed", { timeout: 30_000 });
  // RCT-R55: the reason and the reference; no reconciliation chip, no Reverse
  await expect(shown(page, "main")).toContainText("Entered twice by mistake");
  await expect(shown(page, "main")).toContainText("Transaction");
  await expect(shown(page, '[data-slot="reconciliation"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Reverse expense" })).toHaveCount(0);
  await expect(history(page).first()).toContainText("Expense reversed");

  // RCT-R54 / E32: the stale page still offers Reverse; the server says it isn't posted, the dialog closes, it reads Reversed
  await stale.getByRole("button", { name: "Reverse expense" }).click();
  const staleDialog = stale.getByRole("dialog");
  await staleDialog.locator("textarea").fill("Second try");
  await staleDialog.getByRole("button", { name: "Reverse expense" }).click();
  await expect(stale.getByRole("alert").filter({ hasText: "Only a posted receipt can be reversed." })).toBeVisible({ timeout: 30_000 });
  await expect(stale.getByRole("dialog")).toHaveCount(0);
  await expect(status(stale)).toHaveText("Reversed", { timeout: 30_000 });
  await context.close();
});

test("RCT-R47 RCT-R52 RCT-R55 a wallet receipt waits for reconciliation, and banking can't recategorise its transaction (M28)", async ({ browser, baseURL }) => {
  test.setTimeout(180_000);
  const { context, page } = await signIn(browser, baseURL, "owner");
  const name = vendor("Wallet");
  await page.goto("/financial-records/receipts/new");
  await loaded(page);
  await fillForm(page, { vendor: name, date: today(), category: CATEGORY, account: WALLET, currency: "USD", total: nextTotal() });
  // A business-wide account leaves the owner to pick the branch
  await choose(page, "branch_id", "Toul Kork");
  await saveExpense(page).click();
  await expect(toast(page, /is posted as /)).toBeVisible({ timeout: 30_000 });
  await page.waitForURL(RECEIPT_URL, { timeout: 30_000 });
  await expect(status(page)).toHaveText("Posted", { timeout: 30_000 });
  await expect(shown(page, '[data-slot="reconciliation"]')).toContainText("Waiting to be matched");
  run.walletId = idOf(page.url());
  const code = await codeOf(page);

  // RCT-R52 (UI): the banking Transactions tab can't recategorise the transaction a receipt posted; the server's text shows
  await page.goto("/banking");
  await loaded(page);
  await shown(page, "a[href^='/banking/accounts/']").filter({ hasText: WALLET }).first().click();
  await page.getByRole("tab", { name: "Transactions" }).click();
  await shown(page, 'input[type="search"], input[placeholder="Search transactions"]').first().fill(code);
  const row = shown(page, "table [data-row]").filter({ hasText: code });
  await expect(row).toHaveCount(1, { timeout: 30_000 });
  await row.getByRole("combobox").click();
  await page.getByRole("option", { name: "Rent", exact: true }).click();
  await expect(toast(page, "Change this from its receipt")).toBeVisible({ timeout: 30_000 });
  // nothing changed
  await page.reload();
  await loaded(page);
  await page.getByRole("tab", { name: "Transactions" }).click();
  await shown(page, 'input[type="search"], input[placeholder="Search transactions"]').first().fill(code);
  await expect(shown(page, "table [data-row]").filter({ hasText: code })).toContainText(CATEGORY, { timeout: 30_000 });

  // RCT-R47 / RCT-R52 (API): the web has no reverse button, so these go to the gateway as the signed-in owner
  const detail = await (await gateway(context, `/financial-records/receipts/${run.walletId}`)).json();
  const transactionId: string = detail.data.transaction_id;
  expect(transactionId).toBeTruthy();
  const reverse = await gateway(context, `/bank-statements/transactions/${transactionId}/reverse`, { method: "POST", data: { reason: "Not from here" } });
  expect(reverse.status()).toBe(409);
  expect(await reverse.json()).toMatchObject({ code: "TRANSACTION_NOT_REVERSIBLE", message: "Change this from its receipt" });
  const categories = await (await gateway(context, "/financial-records/categories?type=EXPENSE")).json();
  const list = (categories.data?.content ?? categories.data) as { business_category_id: string; category_name: string }[];
  const rent = list.find((category) => category.category_name === "Rent")!;
  const categorize = await gateway(context, "/bank-statements/transactions/categorize", { method: "POST", data: { transaction_ids: [transactionId], business_category_id: rent.business_category_id } });
  expect(categorize.status(), await categorize.text()).toBe(409);
  expect(await categorize.json()).toMatchObject({ code: "TRANSACTION_NOT_REVERSIBLE", message: "Change this from its receipt" });
  await context.close();
});

test("RCT-R30 RCT-R31 RCT-R50 the owner's list: tabs, number search, branch column and filter; a branch's receipts only in one branch", async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  expect(run.dupVendor, "the duplicate test saves the receipts searched for here").not.toBe("");
  const { context, page } = await signIn(browser, baseURL, "owner");
  await page.goto("/financial-records/receipts");
  await loaded(page);
  const search = page.getByLabel("Search vendor, number or amount");
  const rows = shown(page, "table [data-row]");

  // Vendor search; the owner has the Branch column
  await search.fill(run.dupVendor);
  await expect(rows).toHaveCount(2, { timeout: 30_000 });
  await expect(page.getByRole("columnheader", { name: "Branch" })).toBeVisible();
  await expect(rows.first()).toContainText("Toul Kork");

  // RCT-R50: a number is also an exact total (12.5 = 12.50); text that only looks like one is not
  await search.fill(run.dupTotal);
  await expect(rows).toHaveCount(2, { timeout: 30_000 });
  await expect(rows.first()).toContainText(run.dupVendor);
  await search.fill(`${Number(run.dupTotal)}`);
  await expect(rows).toHaveCount(2, { timeout: 30_000 });
  await search.fill(`$${run.dupTotal}`);
  await expect(page.getByText("No receipts found")).toBeVisible({ timeout: 30_000 });
  await search.fill("");

  // Tabs send the status: Posted shows only posted receipts, and Reversed ones are under All
  const onlyStatus = (text: string) =>
    expect
      .poll(async () => (await rows.locator('[data-slot="status-badge"]').allInnerTexts()).every((badge) => badge === text), { timeout: 30_000 })
      .toBe(true);
  await page.getByRole("tab", { name: "Posted" }).click();
  await expect(rows.first()).toBeVisible({ timeout: 30_000 });
  await onlyStatus("Posted");
  await page.getByRole("tab", { name: "Possible Duplicate" }).click();
  await onlyStatus("Possible Duplicate");
  await page.getByRole("tab", { name: "All" }).click();
  await search.fill(vendor("Posted"));
  await expect(rows).toHaveCount(1, { timeout: 30_000 });
  await expect(rows.first()).toContainText("Reversed");
  await search.fill("");

  // One branch: the branch filter keeps only that branch's receipts, and the cards follow it
  await page.getByRole("button", { name: /^Branch: / }).click();
  await page.getByRole("menuitemradio", { name: "Toul Kork Branch" }).click();
  await expect(rows.first()).toBeVisible({ timeout: 30_000 });
  for (const branch of await rows.locator("td:last-child").allInnerTexts()) expect(branch).toContain("Toul Kork");
  await context.close();
});

test("RCT-R04 an owner switched to one branch saves a receipt in that branch until an account sets it, and the branch filter finds it", async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  const { context, page } = await signIn(browser, baseURL, "owner");
  // The owner's picked branch lives in the session of the page (the shell's branch control)
  const answer = (await (await gateway(context, "/branches?status=active")).json()).data;
  const branches = (answer.content ?? answer.items ?? answer) as { branch_id: string; branch_name: string }[];
  const main = branches.find((branch) => branch.branch_name === "Main Branch")!;
  await page.goto("/financial-records/receipts");
  await page.evaluate((id) => sessionStorage.setItem("selected_branch", id), main.branch_id);
  const name = vendor("Picked");
  const id = await typeIn(page, { vendor: name, total: nextTotal() });
  await expect(shown(page, 'input[name="branch_id"]')).toHaveValue("Main Branch");

  await page.goto("/financial-records/receipts");
  await loaded(page);
  await shown(page, 'input[type="search"]').first().fill(name);
  const rows = shown(page, "table [data-row]");
  await expect(rows).toHaveCount(1, { timeout: 30_000 });
  await expect(rows.first()).toContainText("Main Branch");
  // an account of another branch moves it there (RCT-R12)
  await page.goto(`/financial-records/receipts/${id}`);
  await loaded(page);
  await fillForm(page, { account: TILL });
  await saveLater(page).click();
  await expect(toast(page, "Receipt saved")).toBeVisible();
  await expect(shown(page, 'input[name="branch_id"]')).toHaveValue("Toul Kork Branch");
  await context.close();
});

test("RCT-R30 RCT-R32 the manager's list holds only their branch's receipts and has no branch column or filter", async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  const { context, page } = await signIn(browser, baseURL, "manager");
  await page.goto("/financial-records/receipts");
  await loaded(page);
  const search = page.getByLabel("Search vendor, number or amount");
  const rows = shown(page, "table [data-row]");
  await expect(rows.first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("columnheader", { name: "Branch" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Branch: / })).toHaveCount(0);
  // The Main branch receipt of the cross-branch test is the owner's alone
  await search.fill(vendor("Cross"));
  await expect(page.getByText("No receipts found")).toBeVisible({ timeout: 30_000 });
  // Their own branch's receipt is there
  await search.fill(run.dupVendor);
  await expect(rows).toHaveCount(2, { timeout: 30_000 });
  await context.close();
});

// ---- v6 ---------------------------------------------------------------------------------------------------------
// Sokha Mart has a turned-off branch (Kampot). A manager of a turned-off branch (RCT-M32) isn't among the local accounts, and
// identity data isn't changed to make one: M32 is covered in the contract tests (e2e/contracts/api-responses.spec.ts).
const KAMPOT_TILL = "Kampot Cash USD";

test("RCT-R59 an owner saving onto a turned-off branch gets the server's M31, on 'Paid from', and nothing is saved", async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  const { context, page } = await signIn(browser, baseURL, "owner");
  const name = vendor("Kampot");
  await page.goto("/financial-records/receipts/new");
  await loaded(page);
  // The account gives the branch: Kampot's till
  await fillForm(page, { vendor: name, date: today(), category: CATEGORY, account: KAMPOT_TILL, currency: "USD", total: nextTotal() });
  await saveLater(page).click();
  const message = page.getByText(/^'.+' is turned off\. Pick another branch or account\.$/);
  await expect(message.first()).toBeVisible({ timeout: 30_000 });
  await expect(page).toHaveURL(/\/financial-records\/receipts\/new$/);
  await expect(toast(page, "Receipt saved")).toHaveCount(0);
  // The owner's own branch picker only offers active branches
  await choose(page, "financial_account_id", "Wing Wallet USD");
  await shown(page, '[data-field="branch_id"]').click();
  await expect(page.getByRole("option", { name: /Kampot/ })).toHaveCount(0);
  await page.keyboard.press("Escape");

  // Nothing was saved
  await page.goto("/financial-records/receipts");
  await loaded(page);
  await shown(page, 'input[type="search"]').first().fill(name);
  await expect(page.getByText("No receipts found")).toBeVisible({ timeout: 30_000 });
  await context.close();
});

test("RCT-R31 the owner's branch filter lists the turned-off branch, and filtering by it loads the list and the cards", async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  const { context, page } = await signIn(browser, baseURL, "owner");
  await page.goto("/financial-records/receipts");
  await loaded(page);
  await page.getByRole("button", { name: /^Branch: / }).click();
  const off = page.getByRole("menuitemradio", { name: /Turned off/ });
  await expect(off.first()).toBeVisible();
  await expect(off.first()).toContainText("Kampot");
  await off.first().click();
  // Not a 403 for a branch of the business: the table (or its empty state) and the four cards load
  await expect(page.getByRole("button", { name: /^Branch: .*Turned off/ })).toBeVisible();
  await expect(shown(page, '[data-slot="receipt-cards"] [data-slot="kpi-card"]')).toHaveCount(4, { timeout: 30_000 });
  await expect(shown(page, "table [data-row]").first().or(page.getByText("No receipts match these filters"))).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("The receipt figures couldn't be loaded")).toHaveCount(0);
  await expect(page.getByText("You don't have access to this branch")).toHaveCount(0);
  await context.close();
});

test("RCT-R64 a manager sees their own branch's name on the new form, the review form and the read-only page", async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  const { context, page } = await signIn(browser, baseURL, "manager");
  await page.goto("/financial-records/receipts/new");
  await loaded(page);
  await expect(field(page, "branch_id")).toHaveValue("Toul Kork Branch", { timeout: 30_000 });
  await fillForm(page, { vendor: vendor("Manager"), date: today(), category: CATEGORY, account: TILL, currency: "USD", total: nextTotal() });
  await expect(field(page, "branch_id")).toHaveValue("Toul Kork Branch");
  await saveExpense(page).click();
  await expect(toast(page, /is posted as /)).toBeVisible({ timeout: 30_000 });
  await page.waitForURL(RECEIPT_URL, { timeout: 30_000 });
  // posted: the read-only page names the branch
  await expect(status(page)).toHaveText("Posted", { timeout: 30_000 });
  await expect(shown(page, "main")).toContainText("Toul Kork Branch");

  // an unposted one: the review form
  await typeIn(page, { vendor: vendor("ManagerOpen"), date: today(), total: nextTotal() });
  await page.reload();
  await loaded(page);
  await expect(field(page, "branch_id")).toHaveValue("Toul Kork Branch", { timeout: 30_000 });
  await context.close();
});

test("RCT-R65 the upload page asks before leaving once a file is picked and not yet saved", async ({ browser, baseURL }) => {
  const { context, page } = await signIn(browser, baseURL, "owner");
  const dialogs: string[] = [];
  const watch = (target: Page) => target.on("dialog", (dialog) => void dialog.accept().then(() => dialogs.push(dialog.type())));
  await page.goto("/financial-records/receipts/upload");
  await loaded(page);
  // Nothing picked: leaving is free
  const idle = await context.newPage();
  watch(idle);
  await idle.goto("/financial-records/receipts/upload");
  await loaded(idle);
  await idle.locator("body").click();
  await idle.close({ runBeforeUnload: true });
  expect(dialogs).toEqual([]);

  // A file picked: leaving asks
  watch(page);
  await shown(page, 'input[type="file"]').setInputFiles({ name: "e2e-receipt.pdf", mimeType: "application/pdf", buffer: PDF });
  await expect(page.getByText("e2e-receipt.pdf").first()).toBeVisible();
  await page.locator("body").click();
  await page.close({ runBeforeUnload: true });
  await expect.poll(() => dialogs, { timeout: 10_000 }).toContain("beforeunload");
  await context.close();
});

test("RCT-E36 a receipt id that isn't a UUID shows 'Receipt not found.', for an owner and for a manager", async ({ browser, baseURL }) => {
  for (const role of ["owner", "manager"] as const) {
    const { context, page } = await signIn(browser, baseURL, role);
    await page.goto("/financial-records/receipts/not-a-uuid");
    await expect(page.getByText("Receipt not found.")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("link", { name: "Receipts", exact: true }).last()).toHaveAttribute("href", "/financial-records/receipts");
    await page.goto("/financial-records/receipts/123/review");
    await expect(page.getByText("Receipt not found.")).toBeVisible({ timeout: 30_000 });
    await context.close();
  }
});

test("RCT-E37 a page past the end moves the list to the last page, with a correct footer", async ({ browser, baseURL }) => {
  test.setTimeout(180_000);
  const { context, page } = await signIn(browser, baseURL, "owner");
  // The list has 20 a page: make sure there is a second page, with receipts that are removed again after
  const total = async () => (await (await gateway(context, "/financial-records/receipts?size=1")).json()).data.total_elements as number;
  const made: string[] = [];
  const missing = 21 - (await total());
  for (let n = 0; n < missing; n += 1) {
    const created = await context.request.post(`${process.env.GATEWAY_URL}/api/v1/financial-records/receipts`, {
      headers: { Authorization: `Bearer ${(await context.cookies()).find((cookie) => cookie.name === "lv_access")!.value}` },
      multipart: { receipt: { name: "receipt.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ vendor_name: vendor(`Page ${n}`) })) } },
    });
    expect(created.status()).toBe(201);
    made.push((await created.json()).data.receipt_id);
  }
  try {
    await page.goto("/financial-records/receipts?page=9999");
    await expect(shown(page, "table [data-row]").first()).toBeVisible({ timeout: 30_000 });
    await expect(page).toHaveURL(/\?page=\d+$/, { timeout: 30_000 });
    const last = Number(new URL(page.url()).searchParams.get("page"));
    expect(last).toBeGreaterThan(1);
    expect(last).toBeLessThan(9999);
    const footer = await shown(page, "main").innerText();
    const [, from, to, count] = /Showing (\d+)–(\d+) of (\d+) receipts/.exec(footer)!.map(Number);
    expect(from).toBeLessThanOrEqual(to);
    expect(to).toBe(count);
    expect(Math.ceil(count / 20)).toBe(last);
  } finally {
    for (const id of made) await gateway(context, `/financial-records/receipts/${id}`, { method: "DELETE" });
  }
  await context.close();
});
