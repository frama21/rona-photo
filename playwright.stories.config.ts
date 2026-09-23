import { defineConfig, devices } from "@playwright/test"

/** Story-level a11y (SRS-UIK-005): its own config so the app's dev/preview servers are not started for it. */
export default defineConfig({
  testDir: "./e2e/stories",
  fullyParallel: true,
  reporter: "list",
  use: { baseURL: "http://localhost:6006", ...devices["Desktop Chrome"] },
  webServer: {
    command: "pnpm exec storybook dev -p 6006 --ci --no-open",
    url: "http://localhost:6006",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000
  }
})
