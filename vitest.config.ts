import { defineConfig, type Plugin } from "vitest/config"
import react from "@vitejs/plugin-react"
import { resolve, dirname } from "node:path"
import { fileURLToPath } from "node:url"
import { createRequire } from "node:module"

const __dirname = dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)
// onnxruntime-web's exports map hides ./dist/* (same alias as vite.config.ts)
const ortDist = dirname(require.resolve("onnxruntime-web"))

export default defineConfig({
  // vitest 2 bundles vite@5 types while the app uses vite@6; the plugin is
  // runtime-compatible, so bridge the type-only version mismatch with a cast.
  plugins: [react() as unknown as Plugin[]],
  resolve: {
    alias: {
      "onnxruntime-web/dist": ortDist,
      "@": resolve(__dirname, "./src"),
      "@app": resolve(__dirname, "./src/app"),
      "@features": resolve(__dirname, "./src/features"),
      "@shared": resolve(__dirname, "./src/shared"),
      "@engine": resolve(__dirname, "./src/engine")
    }
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    // `__tests__` is the old layout; `tests/{unit,integration}` the new one (restructure B0–B14). E2E specs never run here.
    include: ["src/**/*.test.{ts,tsx}", "tests/**/*.test.{ts,tsx}"],
    exclude: ["**/node_modules/**", "**/tests/e2e/**", "e2e/**"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: [
        "src/app/init.ts",
        "src/app/main.tsx",
        "src/**/*.test.{ts,tsx}",
        "src/**/__tests__/**",
        "src/**/tests/**",
        "src/test/**",
        "src/**/*.d.ts",
        "src/**/*.stories.tsx",
        "src/**/index.ts"
      ],
      reporter: ["json-summary", "text-summary"],
      reportsDirectory: "coverage"
    }
  }
})
