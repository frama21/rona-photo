// One valid and one invalid case per custom rule, plus the native rules the architecture depends on (restricted
// imports/globals per layer, hooks deps). Runs the real oxlint binary on fixture files written to a temp copy of the
// config and the plugin, so it tests exactly what `bun run lint` does. Run: `bun run test:lint`.
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { after, describe, it } from "node:test"

const root = join(import.meta.dirname, "../..")
const oxlint = join(root, "node_modules/.bin/oxlint")
const dirs: string[] = []
const STRUCTURE_CODES = /^rona\((no-export-all|no-deep-import|filename-convention|max-lines|locales-import)\)$/

/**
 * Lint fixture files in a temp project that shares this repo's config and custom rules.
 * @param files - Map of repo-relative path to file content.
 * @returns Map of path to the sorted rule codes reported, e.g. `rona(element-types)`.
 */
function lint(files: Record<string, string>): Record<string, string[]> {
  const dir = mkdtempSync(join(tmpdir(), "oxlint-rules-"))
  dirs.push(dir)
  cpSync(join(root, "oxlint"), join(dir, "oxlint"), { recursive: true, filter: s => !s.includes("/tests") })
  cpSync(join(root, ".oxlintrc.json"), join(dir, ".oxlintrc.json"))
  for (const [path, code] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), code)
  }
  const run = spawnSync(oxlint, ["-c", ".oxlintrc.json", "--format", "json", "src", "scripts"], {
    cwd: dir,
    encoding: "utf8"
  })
  const found = Object.fromEntries(Object.keys(files).map(p => [p, [] as string[]]))
  for (const d of JSON.parse(run.stdout).diagnostics as { filename: string; code: string }[])
    if (!STRUCTURE_CODES.test(d.code)) found[d.filename]?.push(d.code) // structure rules: see structure.test.ts
  return Object.fromEntries(Object.entries(found).map(([p, codes]) => [p, [...new Set(codes)].sort()]))
}

const imp = (spec: string) => `import * as x from "${spec}"\nexport const a = x\n`
const BOUNDARY = "rona(element-types)"
const ENTRY = "rona(entry-point)"
const DOOR = "rona(core-door)"
const RESTRICTED_IMPORT = "eslint(no-restricted-imports)"
const RESTRICTED_GLOBAL = "eslint(no-restricted-globals)"

// [file, code, expected codes (only those listed here are compared)]
const cases: [string, string, string[]][] = [
  // rona/element-types
  ["src/shared/lib/bad-up.ts", imp("@/features/export"), [BOUNDARY]],
  ["src/shared/lib/ok-down.ts", imp("@/core/lib"), []],
  ["src/core/lib/bad-up.ts", imp("@/features/export"), [BOUNDARY, RESTRICTED_IMPORT]],
  ["src/app/stores/bad.ts", imp("@/features/export"), [BOUNDARY]],
  ["src/app/config/bad.ts", imp("@/features/export"), [BOUNDARY]],
  ["src/features/import/bad-sibling.tsx", imp("@/features/export"), [BOUNDARY]],
  ["src/features/import/ok-own.ts", imp("@/features/import/pages/ImportPage"), []],
  ["src/features/import/ok-stores.ts", imp("@/app/stores"), []],
  ["src/features/import/ok-paths.ts", imp("@/app/router/paths"), []],
  ["src/shared/components/ui/bad-store.tsx", imp("@/app/stores"), [BOUNDARY]],
  ["src/shared/components/photo-menu/ok-store.tsx", imp("@/app/stores"), []],
  ["src/shared/components/rating/bad-store.tsx", imp("@/app/stores"), [BOUNDARY]],
  // core is reached through its five doors (ADR-0058)
  ["src/features/export/ok-door.ts", imp("@/core/render"), []],
  ["src/features/export/bad-deep.ts", imp("@/core/render/services"), [DOOR]],
  ["src/app/stores/bad-reexport.ts", 'export * as x from "@/core/project/helpers"\n', [DOOR]],
  [
    "src/features/export/ok-lazy.ts",
    '/** Lazy. @returns The module. */\nexport const a = () => import("@/core/render/services")\n',
    []
  ],
  ["src/features/export/bad-helpers.ts", imp("@/core/helpers"), [DOOR]],
  ["src/shared/helpers/core.helpers.ts", 'export * as x from "@/core/helpers"\n', []],
  ["src/features/export/tests/ok-test.ts", imp("@/core/render/services"), []],
  ["src/core/export/ok-inside.ts", imp("@/core/render/services"), []],
  // rona/entry-point
  ["src/app/modals/bad-deep.tsx", imp("@/features/export/pages/ExportPage"), [ENTRY]],
  ["src/app/modals/ok-index.tsx", imp("@/features/export"), []],
  ["src/app/i18n/ok-i18n.ts", imp("@/features/export/i18n/en"), []],
  ["src/app/router/ok-routes.ts", imp("@/features/library/routes"), []],
  ["src/features/export/index.ts", imp("@/features/export/pages/ExportPage"), []],
  // native no-restricted-imports / no-restricted-globals per layer
  ["src/core/lib/react.ts", 'import React from "react"\nexport const a = React\n', [RESTRICTED_IMPORT]],
  ["src/core/lib/shared.ts", imp("@/shared/lib/cn"), [BOUNDARY, RESTRICTED_IMPORT]],
  ["src/core/lib/entities.ts", imp("@/core/entities/image-record"), []],
  ["src/core/lib/dom.ts", "export const a = document.title\n", [RESTRICTED_GLOBAL]],
  ["src/core/storage/ok-dom.ts", "export const a = document.title\n", []],
  // core carries no translations and no bundler syntax: the app hands them in (ADR-0058)
  ["src/core/storage/bad-i18n.ts", imp("@/shared/i18n"), [BOUNDARY, RESTRICTED_IMPORT]],
  ["src/core/lib/bad-asset.ts", 'import u from "x/y.wasm?url"\nexport const a = u\n', ["rona(no-bundler-syntax)"]],
  ["src/core/lib/bad-env.ts", "export const a = import.meta.env.DEV\n", ["rona(no-bundler-syntax)"]],
  ["src/core/lib/ok-meta-url.ts", 'export const a = new URL("./w.ts", import.meta.url)\n', []],
  ["src/shared/lib/ok-env.ts", "export const a = import.meta.env.DEV\n", []],
  ["src/core/storage/bad-shared.ts", imp("@/shared/lib/cn"), [BOUNDARY, RESTRICTED_IMPORT]],
  // rona/require-jsdoc
  ["src/shared/helpers/doc-bad.helper.ts", "export function noDoc() {\n  return 1\n}\n", ["rona(require-jsdoc)"]],
  ["src/shared/helpers/doc-arrow-bad.helper.ts", "export const noDoc = () => 1\n", ["rona(require-jsdoc)"]],
  ["src/shared/helpers/doc-component-ok.tsx", "export function Comp() {\n  return null\n}\n", []],
  [
    "src/shared/helpers/doc-ok.helper.ts",
    "/**\n * Doc.\n * @returns One.\n */\nexport function doc() {\n  return 1\n}\n",
    []
  ],
  [
    "src/shared/helpers/doc-pragma-ok.helper.ts",
    "/**\n * Doc.\n * @returns One.\n */\n// prettier-ignore\nexport function doc() {\n  return 1\n}\n",
    []
  ],
  ["src/shared/tests/unit/doc.test.ts", "function noDocInTests() {\n  return 1\n}\nnoDocInTests()\n", []],
  // rona/check-param-names
  [
    "src/shared/helpers/param-bad.helper.ts",
    "/**\n * Doc.\n * @param wrong - Name.\n * @returns One.\n */\nexport function doc(right: number) {\n  return right\n}\n",
    ["rona(check-param-names)", "rona(require-param)"]
  ],
  [
    "src/shared/helpers/param-ok.helper.ts",
    "/**\n * Doc.\n * @param right - Name.\n * @returns One.\n */\nexport function doc(right: number) {\n  return right\n}\n",
    []
  ],
  // rona/require-param
  [
    "src/shared/helpers/missing-param.helper.ts",
    "/**\n * Doc.\n * @returns One.\n */\nexport function doc(right: number) {\n  return right\n}\n",
    ["rona(require-param)"]
  ],
  // rona/require-returns
  [
    "src/shared/helpers/missing-returns.helper.ts",
    "/**\n * Doc.\n * @param right - Name.\n */\nexport function doc(right: number) {\n  return right\n}\n",
    ["rona(require-returns)"]
  ],
  [
    "src/shared/helpers/void-ok.helper.ts",
    "/**\n * Doc.\n * @param right - Name.\n */\nexport function doc(right: number) {\n  console.warn(right)\n}\n",
    []
  ],
  // rona/no-jsdoc-types
  [
    "src/shared/helpers/types-bad.helper.ts",
    "/**\n * Doc.\n * @param {number} right - Name.\n * @returns One.\n */\nexport function doc(right: number) {\n  return right\n}\n",
    ["rona(no-jsdoc-types)"]
  ],
  // native react-hooks/exhaustive-deps and rules-of-hooks
  [
    "src/shared/hooks/deps-bad.hook.ts",
    'import { useEffect } from "react"\n\n/**\n * Hook.\n * @param n - Value.\n */\nexport function useX(n: number) {\n  useEffect(() => {\n    console.warn(n)\n  }, [])\n}\n',
    ["react-hooks(exhaustive-deps)"]
  ]
]

describe("rona oxlint rules", () => {
  const result = lint(Object.fromEntries(cases.map(([p, c]) => [p, c])))
  for (const [path, , expected] of cases)
    it(path, () => {
      const got = result[path].filter(c => c.startsWith("rona(") || /restricted/.test(c) || /hooks/.test(c))
      assert.deepEqual(got, [...expected].sort())
    })
})

after(() => dirs.forEach(d => rmSync(d, { recursive: true, force: true })))
