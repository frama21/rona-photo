import js from "@eslint/js"
import { defineConfig, globalIgnores } from "eslint/config"
import ts from "typescript-eslint"
import react from "eslint-plugin-react"
import reactHooks from "eslint-plugin-react-hooks"
import jsxA11y from "eslint-plugin-jsx-a11y"
import boundaries from "eslint-plugin-boundaries"
import jsdoc from "eslint-plugin-jsdoc"

const REACT_AND_UI = [
  "react",
  "react-dom",
  "react/*",
  "react-dom/*",
  "@/shared/*",
  "@/app/*",
  "@/modules/*",
  // Entities (ex engine/domain) are React-free data + guards; the engine and workers may use them.
  "!@/shared/entities",
  "!@/shared/entities/**"
]

// JSDoc (all warnings): every function needs a doc comment with @param and @returns. Types stay in TypeScript, not
// in the tags. React components (PascalCase) are exempt, and so are inline callbacks: only named functions, functions
// assigned to a variable, and class methods are checked.
const JSDOC_TESTS = [
  "**/__tests__/**",
  "**/tests/**",
  "**/*.test.{ts,tsx,mjs}",
  "**/*.spec.{ts,tsx}",
  "**/*.stories.{ts,tsx}",
  "tests/**"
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
    "graphify-out",
    // Read-only copy of the creative-suite design-system guide, synced from the workspace root (ADR-0037).
    "design-system",
    // Build output of scripts/build-jpeg-wasm.sh and scripts/build-libraw-wasm.sh (Emscripten glue), vendored verbatim.
    "src/core/codecs/*/vendor"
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
      // ADR-0020: app / modules / core / shared. Specific patterns come first (boundaries matches the first one).
      "boundaries/elements": [
        { type: "app-stores", pattern: "src/app/(stores|config)" },
        { type: "app-paths", pattern: "src/app/router/paths.ts", mode: "file" },
        { type: "app", pattern: "src/app" },
        { type: "module", pattern: "src/modules/*", capture: ["module"] },
        { type: "core", pattern: "src/core" },
        // Pure primitives (props only). Any other shared/components/<name>/ is a complex component laid out like a
        // module, which may use the global store (owner rule, ADR-0020).
        { type: "shared-components", pattern: "src/shared/components/(ui|a11y|rating)" },
        { type: "shared-complex", pattern: "src/shared/components/*", capture: ["component"] },
        { type: "entities", pattern: "src/shared/entities" },
        // Store-bound services used by several modules (catalog, processing, enhance): like complex shared components,
        // they may use the global store (ADR-0021).
        { type: "shared-services", pattern: "src/shared/services/*", capture: ["service"] },
        { type: "shared", pattern: "src/shared" }
      ]
    },
    rules: {
      ...react.configs.flat.recommended.rules,
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.flatConfigs.recommended.rules,
      // FSD layer boundaries (TDD §3.2)
      // The dependency table of ADR-0020: app → everything (modules only through their entry, see below); a module →
      // itself, app/stores, app/config, app/router/paths, core and shared; core and shared never reach app or modules;
      // app/stores and app/config never reach modules.
      "boundaries/element-types": [
        "error",
        {
          default: "disallow",
          rules: [
            {
              from: "app",
              allow: [
                "app",
                "app-stores",
                "app-paths",
                "module",
                "core",
                "shared",
                "shared-components",
                "shared-complex",
                "entities",
                "shared-services"
              ]
            },
            { from: "app-stores", allow: ["app-stores", "core", "shared", "shared-components", "entities"] },
            { from: "app-paths", allow: [] },
            {
              from: "module",
              allow: [
                ["module", { module: "${from.module}" }],
                "app-stores",
                "app-paths",
                "core",
                "shared",
                "shared-components",
                "shared-complex",
                "entities",
                "shared-services"
              ]
            },
            { from: "core", allow: ["core", "shared", "entities"] },
            { from: "entities", allow: ["entities", "core"] },
            { from: "shared", allow: ["shared", "core", "shared-components", "entities"] },
            { from: "shared-components", allow: ["shared", "shared-components", "entities"] },
            {
              from: "shared-services",
              allow: [
                "shared",
                "shared-components",
                "shared-complex",
                "shared-services",
                "entities",
                "core",
                "app-stores",
                "app-paths"
              ]
            },
            {
              from: "shared-complex",
              allow: [
                "shared",
                "shared-components",
                "shared-complex",
                "entities",
                "core",
                "app-stores",
                "app-paths",
                "shared-services"
              ]
            }
          ]
        }
      ],
      // A module is reached from outside only through its entry (routes.ts for a page, index.ts for a modal) and its
      // catalogue part (app/i18n).
      "boundaries/entry-point": [
        "error",
        {
          default: "allow",
          rules: [
            { target: ["module"], disallow: ["**"] },
            { target: ["module"], allow: ["index.ts", "routes.ts", "i18n/*.ts"] }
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
