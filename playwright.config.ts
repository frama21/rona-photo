import { defineConfig, devices } from "@playwright/test"

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  reporter: "html",
  use: {
    baseURL: "http://localhost:5173",
    trace: "on-first-retry"
  },
  projects: [
    { name: "chromium", testIgnore: ["golden/**", "perf/**", "flows/**"], use: { ...devices["Desktop Chrome"] } },
    // User-journey flows (UJ-*) on the dev server, software GL like the golden project.
    {
      name: "flows",
      testMatch: "flows/**/*.spec.ts",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: {
          args: [
            "--use-angle=swiftshader",
            "--enable-unsafe-swiftshader",
            "--ignore-gpu-blocklist",
            "--enable-unsafe-webgpu",
            "--enable-features=Vulkan"
          ]
        }
      }
    },
    // Production-build performance baseline (needs `pnpm build`; serves it on :4173).
    { name: "perf", testMatch: "perf/**/*.spec.ts", use: { ...devices["Desktop Chrome"] } },
    {
      // Deterministic software rendering (SwiftShader) so references never depend on a GPU (ADR-0009).
      name: "golden",
      testMatch: "golden/**/*.spec.ts",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: {
          args: [
            "--use-angle=swiftshader",
            "--enable-unsafe-swiftshader",
            "--ignore-gpu-blocklist",
            "--enable-unsafe-webgpu",
            "--enable-features=Vulkan",
            "--disable-gpu-rasterization"
          ]
        }
      }
    }
  ],
  webServer: [
    { command: "pnpm dev", url: "http://localhost:5173", reuseExistingServer: !process.env.CI },
    {
      command: "pnpm preview --port 4173 --strictPort",
      url: "http://localhost:4173",
      reuseExistingServer: !process.env.CI
    }
  ]
})
