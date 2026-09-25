import js from "@eslint/js"
import { defineConfig, globalIgnores } from "eslint/config"
import ts from "typescript-eslint"
import react from "eslint-plugin-react"
import reactHooks from "eslint-plugin-react-hooks"
import jsxA11y from "eslint-plugin-jsx-a11y"
import boundaries from "eslint-plugin-boundaries"
import jsdoc from "eslint-plugin-jsdoc"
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
  "@features/*",
  "@/shared/*",
  "@/app/*",
  "@/features/*",
  // Entities (ex engine/domain) are React-free data + guards; the engine and workers may use them.
  "!@/shared/entities",
  "!@/shared/entities/**"
]

const featureRules = buildFeatureRules(featureGraph)

// JSDoc (all warnings): every function needs a doc comment with @param and @returns. Types stay in TypeScript, not
// in the tags. React components (PascalCase) are exempt, and so are inline callbacks: only named functions, functions
// assigned to a variable, and class methods are checked.
const JSDOC_TESTS = [
  "**/__tests__/**",
  "**/tests/**",
  "**/*.test.{ts,tsx,mjs}",
  "**/*.spec.{ts,tsx}",
  "**/*.stories.{ts,tsx}",
  "src/test/**"
]
// Only named, non-component functions and class methods; reused so components with a doc comment are not asked
// for @param/@returns either.
const JSDOC_CONTEXTS = [
  "FunctionDeclaration:not([id.name=/^[A-Z]/])",
  "VariableDeclarator:not([id.name=/^[A-Z]/]) > ArrowFunctionExpression",
  "VariableDeclarator:not([id.name=/^[A-Z]/]) > FunctionExpression",
  "MethodDefinition:not([kind=/^(constructor|get|set)$/]) > FunctionExpression"
]
const jsdocRules = {
  "jsdoc/require-jsdoc": [
    "warn",
    {
      require: { FunctionDeclaration: false, ArrowFunctionExpression: false, FunctionExpression: false },
      contexts: JSDOC_CONTEXTS
    }
  ],
  "jsdoc/require-param": ["warn", { checkDestructuredRoots: false, contexts: JSDOC_CONTEXTS }],
  "jsdoc/require-returns": ["warn", { contexts: JSDOC_CONTEXTS }],
  // Inline object types don't need a @param per property; wrong names are still reported.
  "jsdoc/check-param-names": ["warn", { checkDestructured: false }],
  "jsdoc/require-param-description": "warn",
  "jsdoc/require-returns-description": "warn"
}

export default defineConfig(
  globalIgnores([
    "dist",
    "dev-dist",
    "node_modules",
    "coverage",
    "playwright-report",
    "test-results",
    "graphify-out"
  ]),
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
        __dirname: "readonly",
        fetch: "readonly" // global since Node 18; used by scripts/verify-deployment.mjs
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
        navigator: "readonly",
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
        // Target layout (restructure B0): app-stores, app-paths, module, core, shared-components. They coexist
        // with the old FSD elements until B14 removes engine/store/features; more specific patterns come first.
        { type: "app-stores", pattern: "src/app/(stores|config)" },
        { type: "app-paths", pattern: "src/app/router/paths.ts", mode: "file" },
        { type: "module", pattern: "src/modules/*", capture: ["module"] },
        { type: "core", pattern: "src/core" },
        // Pure primitives (props only). Any other shared/components/<name>/ is a complex component laid out like a module,
        // which may use the global store (owner rule, ADR-0020).
        { type: "shared-components", pattern: "src/shared/components/(ui|a11y|rating)" },
        { type: "shared-complex", pattern: "src/shared/components/*", capture: ["component"] },
        { type: "entities", pattern: "src/shared/entities" },
        { type: "store", pattern: "src/shared/store" },
        { type: "app", pattern: "src/app" },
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
            { from: "engine", allow: ["engine", "core", "entities"] },
            { from: "store", allow: ["store", "engine", "shared", "core", "shared-components", "entities"] },
            {
              from: "app",
              allow: [
                "app",
                "store",
                "engine",
                "features",
                "shared",
                "app-stores",
                "app-paths",
                "module",
                "core",
                "shared-components",
                "entities",
                "shared-complex"
              ]
            },
            {
              from: "features",
              allow: [
                "features",
                "store",
                "engine",
                "shared",
                "app-stores",
                "app-paths",
                "core",
                "shared-components",
                "entities",
                "shared-complex"
              ]
            },
            // Target rules (restructure plan §2): stores/config never reach modules; a module reaches only itself;
            // core and shared never reach app or modules; shared/components stay pure (no core, no store).
            {
              from: "app-stores",
              allow: ["app-stores", "store", "engine", "core", "shared", "shared-components", "entities"]
            },
            {
              from: "module",
              allow: [
                ["module", { module: "${from.module}" }],
                "app-stores",
                "app-paths",
                "store",
                "engine",
                "core",
                "shared",
                "shared-components",
                "entities",
                "shared-complex"
              ]
            },
            { from: "core", allow: ["core", "shared", "entities"] },
            { from: "shared-components", allow: ["shared", "shared-components", "entities"] },
            {
              from: "shared-complex",
              allow: [
                "shared",
                "shared-components",
                "shared-complex",
                "entities",
                "core",
                "app-stores",
                "app-paths"
              ]
            },
            // Entities are pure data + trust-boundary guards; core/lib (ex engine/util) is their only non-entity import.
            { from: "entities", allow: ["entities", "core"] },
            { from: "shared", allow: ["shared", "engine", "core", "shared-components", "entities"] }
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
    // core is React-free and worker-safe (SRS-ARC-004, ADR-0002): it may import only itself and the entities.
    // shared/entities (ex engine/domain) runs in the same workers, so the same ban applies to it (ADR-0020).
    files: ["src/core/**/*.{ts,tsx}", "src/shared/entities/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: REACT_AND_UI, message: "src/core must not import React, UI or app layers (ADR-0002)." }
          ]
        }
      ],
      "no-restricted-globals": [
        "error",
        ...["document", "window", "localStorage", "sessionStorage"].map(name => ({
          name,
          message: "core code must run in a Web Worker: no DOM globals."
        }))
      ]
    }
  },
  {
    // core/storage (ex shared/api) is main-thread I/O by nature: File System Access pickers need `window`, the save
    // fallback a `document` anchor, and idb-client still throws a translated message. Scoped exception (ADR-0020);
    // still no React/UI. ponytail: error codes instead of t() here would let storage drop the i18n import.
    files: ["src/core/storage/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [...REACT_AND_UI, "!@/shared/i18n"],
              message: "core/storage may use @/shared/i18n only (ADR-0020)."
            }
          ]
        }
      ],
      "no-restricted-globals": "off"
    }
  },
  ...featureRules,
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: JSDOC_TESTS,
    ...jsdoc.configs["flat/recommended-typescript"],
    rules: { ...jsdoc.configs["flat/recommended-typescript"].rules, ...jsdocRules }
  },
  {
    // Node scripts are plain JS: the same rules, and JSDoc {types} are welcome but not required.
    files: ["scripts/**/*.mjs"],
    ignores: JSDOC_TESTS,
    ...jsdoc.configs["flat/recommended-typescript-flavor"],
    rules: {
      ...jsdoc.configs["flat/recommended-typescript-flavor"].rules,
      ...jsdocRules,
      "jsdoc/require-param-type": "off",
      "jsdoc/require-returns-type": "off"
    }
  }
)
