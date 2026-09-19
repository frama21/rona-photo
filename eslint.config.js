import js from "@eslint/js"
import ts from "typescript-eslint"
import react from "eslint-plugin-react"
import reactHooks from "eslint-plugin-react-hooks"
import jsxA11y from "eslint-plugin-jsx-a11y"
import boundaries from "eslint-plugin-boundaries"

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
        // `store` must precede `app` — boundaries matches the first pattern, and
        // the global Zustand store lives in app/store but is deliberately consumed
        // app-wide (see the allow-list), unlike the rest of the app layer.
        { type: "store", pattern: "src/app/store" },
        { type: "app", pattern: "src/app" },
        { type: "pages", pattern: "src/pages" },
        { type: "widgets", pattern: "src/widgets" },
        { type: "features", pattern: "src/features" },
        { type: "entities", pattern: "src/entities" },
        { type: "shared", pattern: "src/shared" },
        { type: "helpers", pattern: "src/helpers" }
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
            // The global Zustand store (app/store) is a distinct `store` element
            // consumed app-wide by design; it may reach data/service layers but
            // not the UI layers above it.
            { from: "store", allow: ["store", "features", "entities", "shared", "helpers"] },
            {
              from: "app",
              allow: ["app", "store", "pages", "widgets", "features", "entities", "shared", "helpers"]
            },
            { from: "pages", allow: ["pages", "store", "widgets", "features", "entities", "shared", "helpers"] },
            { from: "widgets", allow: ["widgets", "store", "features", "entities", "shared", "helpers"] },
            { from: "features", allow: ["features", "store", "entities", "shared", "helpers"] },
            { from: "entities", allow: ["entities", "shared"] },
            { from: "shared", allow: ["shared"] },
            // helpers decode files into entity-typed shapes, so they import entity
            // *types* (ImageRecord, ExifData) in addition to shared.
            { from: "helpers", allow: ["helpers", "shared", "entities"] }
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
  }
)
