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
    // Module-local E2E specs (src/modules/<name>/tests/e2e); cross-module journeys stay in e2e/.
    {
      name: "modules",
      testDir: "./src/modules",
      testMatch: "**/tests/e2e/**/*.spec.ts",
      use: { ...devices["Desktop Chrome"] }
    },
    {
      name: "chromium",
      testIgnore: [
        "golden/**",
        "perf/**",
        "flows/**",
        "visual/**",
        "pwa/**",
        "soak/**",
        "xbrowser/**",
        "deploy/**",
        // Storybook specs run against the Storybook server (playwright.stories.config.ts), not the app.
        "stories/**"
      ],
      use: { ...devices["Desktop Chrome"] }
    },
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
            "--ignore-gpu-blocklist"
            // No --enable-unsafe-webgpu: with it the Develop preview canvas stays blank in headless screenshots
            // (edit-export "canvas should change"); the app falls back to WebGL2. WebGPU is covered by the golden project.
          ]
        }
      }
    },
    // The mobile export flow on WebKit with an iPhone profile (Chromium/Pixel runs it inside `flows`).
    {
      name: "mobile-webkit",
      testMatch: "flows/mobile-*.spec.ts",
      use: { ...devices["iPhone 14"] }
    },
    // Screenshot baselines per breakpoint × theme × locale (SRS-NFR-025); software GL like flows.
    {
      name: "visual",
      testMatch: "visual/**/*.spec.ts",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: {
          args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
        }
      }
    },
    // Offline journey on the production build with its service worker (needs `pnpm build`; serves it on :4173).
    {
      name: "pwa",
      testMatch: "pwa/**/*.spec.ts",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: {
          args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
        }
      }
    },
    // Production-build performance baseline (needs `pnpm build`; serves it on :4173).
    // Reduced smoke set on the other engines (SRS-NFR-027): `pnpm exec playwright install firefox webkit` once.
    { name: "firefox", testMatch: "xbrowser/**/*.spec.ts", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", testMatch: "xbrowser/**/*.spec.ts", use: { ...devices["Desktop Safari"] } },
    // Long-running heap check on the production build (needs `pnpm build`; serves it on :4173). Not part of test:perf.
    {
      name: "soak",
      testMatch: "soak/**/*.spec.ts",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: {
          args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
        }
      }
    },
    { name: "perf", testMatch: "perf/**/*.spec.ts", use: { ...devices["Desktop Chrome"] } },
    // Post-deploy smoke against a real, just-published URL (SRS-NFR-019); skips itself when DEPLOY_URL isn't
    // set, so it's a no-op unless run by hand after a deploy (`pnpm verify:deploy` / `DEPLOY_URL=... pnpm exec playwright test --project=deploy`).
    { name: "deploy", testMatch: "deploy/**/*.spec.ts", use: { ...devices["Desktop Chrome"] } },
    {
      // Deterministic software rendering (SwiftShader) so references never depend on a GPU (ADR-0009).
      name: "golden",
      testMatch: "golden/**/*.spec.ts",
      // Renders are bit-identical run to run (P0 measurement), so a real regression fails twice; one retry only absorbs a
      // transient dev-server hiccup seen twice right after a full CI run (not reproducible in 6 reruns).
      retries: 1,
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
