import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  testMatch: [
    "**/bakong-khqr/logic.spec.ts",
    "**/banking-accounts/logic.spec.ts",
    "**/contracts/api-responses.spec.ts",
    "**/dashboard/logic.spec.ts",
    "**/forecasting/logic.spec.ts",
    "**/monthly-reports/logic.spec.ts",
    "**/receipts/logic.spec.ts",
  ],
  fullyParallel: false,
  reporter: "list",
});
