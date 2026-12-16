import { defineConfig, devices } from "@playwright/test"

// Ports are per app so the three suite apps can run e2e at the same time: RONA dev 5174, preview 4174 (NATA 5175/4175,
// KALA 5173/4176). Override with E2E_DEV_PORT / E2E_PORT.
const DEV_PORT = process.env.E2E_DEV_PORT ?? 5174
const PREVIEW_PORT = process.env.E2E_PORT ?? 4174

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  reporter: "html",
  use: {
    baseURL: `http://localhost:${DEV_PORT}`,
    trace: "on-first-retry"
  },
  projects: [
    {
      name: "chromium",
      testIgnore: [
        "golden/**",
        "headless/**",
        "perf/**",
        "flows/**",
        "visual/**",
        "pwa/**",
        "soak/**",
        "xbrowser/**",
        "deploy/**"
      ],
      use: { ...devices["Desktop Chrome"] }
    },
    // The engine without the app or React (ADR-0058), on the dev server, software GL like the golden project.
    {
      name: "headless",
      testMatch: "headless/**/*.spec.ts",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: {
          args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
        }
      }
    },
    // User-journey flows (UJ-*) on the dev server, software GL like the golden project.
    {
      name: "flows",
      // Cross-cutting journeys in e2e/flows plus the feature-owned specs in <feature>/tests/e2e-test.
      testDir: ".",
      testMatch: ["e2e/flows/**/*.spec.ts", "src/**/tests/e2e-test/**/*.spec.ts"],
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
      testDir: ".",
      testMatch: ["e2e/flows/mobile-*.spec.ts", "src/**/tests/e2e-test/**/mobile-*.spec.ts"],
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
    // Offline journey on the production build with its service worker (needs `bun run build`; serves it on E2E_PORT, default :4174).
    {
      name: "pwa",
      // One at a time: Auto gives the model 4 s, which tests running side by side can exceed.
      workers: 1,
      testMatch: "pwa/**/*.spec.ts",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: {
          args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
        }
      }
    },
    // Production-build performance baseline (needs `bun run build`; serves it on E2E_PORT, default :4174).
    // Reduced smoke set on the other engines (SRS-NFR-027): `bunx playwright install firefox webkit` once.
    { name: "firefox", testMatch: "xbrowser/**/*.spec.ts", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", testMatch: "xbrowser/**/*.spec.ts", use: { ...devices["Desktop Safari"] } },
    // Long-running heap check on the production build (needs `bun run build`; serves it on E2E_PORT, default :4174). Not part of test:perf.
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
    // set, so it's a no-op unless run by hand after a deploy (`bun run verify:deploy` / `DEPLOY_URL=... bunx playwright test --project=deploy`).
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
    {
      command: `bun run dev --port ${DEV_PORT} --strictPort`,
      url: `http://localhost:${DEV_PORT}`,
      reuseExistingServer: !process.env.CI
    },
    {
      command: `bun run preview --port ${PREVIEW_PORT} --strictPort`,
      url: `http://localhost:${PREVIEW_PORT}`,
      reuseExistingServer: !process.env.CI
    }
  ]
})
