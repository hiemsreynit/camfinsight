import { defineConfig, devices } from "@playwright/test";

const storageState = process.env.PLAYWRIGHT_STORAGE_STATE;

// End-to-end tests run against a production build on port 3100 (not the dev server), so
// they see the prerendered page the visitor gets. Specs switch `reducedMotion`,
// `colorScheme`, `javaScriptEnabled` and `hasTouch` per test.
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://localhost:3100",
    trace: "on-first-retry",
    ...(storageState ? { storageState } : {}),
  },
  webServer: {
    command: "pnpm build && pnpm start -p 3100",
    url: "http://localhost:3100",
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
});
