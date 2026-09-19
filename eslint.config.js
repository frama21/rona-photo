import js from "@eslint/js"
import ts from "typescript-eslint"
import react from "eslint-plugin-react"
import reactHooks from "eslint-plugin-react-hooks"
import jsxA11y from "eslint-plugin-jsx-a11y"
import boundaries from "eslint-plugin-boundaries"
import { readFileSync } from "node:fs"
import buildFeatureRules from "./scripts/feature-rules.mjs"

// Feature dependency graph (ADR-0001). Rules are generated for migrated features only.
const featureGraph = JSON.parse(readFileSync(new URL("./features.graph.json", import.meta.url), "utf8"))

const REACT_AND_UI = [
  "react",
  "react-dom",
  "react/*",
  "react-dom/*",
  "@shared/*",
  "@app/*",
  "@pages/*",
  "@widgets/*",
  "@features/*"
]

const featureRules = buildFeatureRules(featureGraph)

export default ts.config(
  {
    ignores: [
      "dist",
      "dev-dist",
      "node_modules",
      "coverage",
      "playwright-report",
      "test-results",
      ".kilo",
      "graphify-out"
    ]
  },
  js.configs.recommended,
  ...ts.configs.recommended,
  {
    // Node.js scripts (icon generator, tooling)
    files: ["scripts/**/*.mjs", "docs/**/*.mjs", "*.config.{js,ts}"],
    languageOptions: {
      globals: {
        Buffer: "readonly",
        console: "readonly",
        process: "readonly",
        URL: "readonly",
        __dirname: "readonly"
      }
    }
  },
  {
    // Plain browser scripts served verbatim from /public — they run before the
    // bundle and are not part of the TypeScript program.
    files: ["public/**/*.js"],
    languageOptions: {
      globals: {
        document: "readonly",
        localStorage: "readonly",
        window: "readonly"
      }
    },
    rules: {
      // `catch (e) {}` with an intentionally unused binding is the whole point
      // of these guards — the fallback is the default, not an error path.
      "@typescript-eslint/no-unused-vars": ["error", { caughtErrors: "none" }]
    }
  },
  {
    files: ["**/*.{ts,tsx}"],
    plugins: {
      react,
      "react-hooks": reactHooks,
      "jsx-a11y": jsxA11y,
      boundaries
    },
    languageOptions: {
      parserOptions: {
        ecmaFeatures: { jsx: true }
      }
    },
    settings: {
      react: { version: "detect" },
      // Without a resolver, eslint-plugin-boundaries cannot map the `@app/…`
      // path aliases (declared in tsconfig.app.json) to files, so the boundary
      // rule below silently never fires. The TypeScript resolver closes that gap
      // and makes FSD enforcement real (Principles.md ▸ Structural cleanliness).
      "import/resolver": {
        typescript: { project: "tsconfig.app.json" },
        node: { extensions: [".ts", ".tsx", ".js", ".jsx"] }
      },
      "boundaries/elements": [
        // `store` must precede `shared` — boundaries matches the first pattern, and
        // the global Zustand store lives in shared/store but is consumed app-wide
        // (see the allow-list), while it may only reach engine and shared code.
        { type: "engine", pattern: "src/engine" },
        { type: "store", pattern: "src/shared/store" },
        { type: "app", pattern: "src/app" },
        { type: "pages", pattern: "src/pages" },
        { type: "widgets", pattern: "src/widgets" },
        { type: "features", pattern: "src/features" },
        { type: "shared", pattern: "src/shared" }
      ]
    },
    rules: {
      ...react.configs.flat.recommended.rules,
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.flatConfigs.recommended.rules,
      // FSD layer boundaries (TDD §3.2)
      "boundaries/element-types": [
        "error",
        {
          default: "disallow",
          rules: [
            // The global Zustand store (shared/store) is a distinct `store` element
            // consumed app-wide by design; it may reach data/service layers but
            // not the UI layers above it.
            { from: "engine", allow: ["engine"] },
            { from: "store", allow: ["store", "engine", "shared"] },
            {
              from: "app",
              allow: ["app", "store", "engine", "pages", "widgets", "features", "shared"]
            },
            {
              from: "pages",
              allow: ["pages", "store", "engine", "widgets", "features", "shared"]
            },
            {
              from: "widgets",
              allow: ["widgets", "store", "engine", "features", "shared"]
            },
            { from: "features", allow: ["features", "store", "engine", "shared"] },
            { from: "shared", allow: ["shared", "engine"] }
          ]
        }
      ],
      "no-console": ["warn", { allow: ["error", "warn"] }],
      "no-debugger": "error",
      "prefer-const": "error",
      "no-var": "error",
      "react/react-in-jsx-scope": "off",
      "react/prop-types": "off",
      "react-hooks/exhaustive-deps": "warn",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }]
    }
  },
  {
    // The engine is React-free and worker-safe (SRS-ARC-004, ADR-0002): it may import only itself.
    files: ["src/engine/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: REACT_AND_UI, message: "src/engine must not import React, UI or app layers (ADR-0002)." }
          ]
        }
      ],
      "no-restricted-globals": [
        "error",
        ...["document", "window", "localStorage", "sessionStorage"].map(name => ({
          name,
          message: "engine code must run in a Web Worker: no DOM globals."
        }))
      ]
    }
  },
  ...featureRules
)
