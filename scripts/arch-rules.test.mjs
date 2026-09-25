// Each architecture rule must fail on a deliberate violation (SRS-ARC-003/004, ADR-0001/0002).
// Lints in-memory snippets with the REAL eslint.config.js; feature rules are exercised through a
// throw-away config that marks two features as migrated.
import test from "node:test"
import assert from "node:assert/strict"
import { ESLint } from "eslint"

const eslint = new ESLint({ cwd: process.cwd() })
const rules = async (code, filePath) => (await eslint.lintText(code, { filePath }))[0].messages.map(m => m.ruleId)

test("engine: React and UI layers are forbidden", async () => {
  assert.ok(
    (await rules('import React from "react"\nexport const a = React\n', "src/core/lib/x.ts")).includes(
      "no-restricted-imports"
    )
  )
  assert.ok(
    (await rules('import { cn } from "@/shared/lib/cn"\nexport const a = cn\n', "src/core/lib/x.ts")).includes(
      "no-restricted-imports"
    )
  )
})

test("engine: DOM globals are forbidden (must run in a worker)", async () => {
  assert.ok(
    (await rules("export const a = document.title\n", "src/core/lib/x.ts")).includes("no-restricted-globals")
  )
})

test("engine: importing itself is fine", async () => {
  assert.deepEqual(
    await rules('import { clamp } from "@/core/lib"\nexport const a = clamp(1, 0, 2)\n', "src/core/render/x.ts"),
    []
  )
})

test("layers: shared may not import features (boundaries)", async () => {
  assert.ok(
    (await rules('import { x } from "@/features/metadata"\nexport const a = x\n', "src/shared/lib/x.ts")).includes(
      "boundaries/element-types"
    )
  )
})

test("layers: core may not import features or app (boundaries)", async () => {
  assert.ok(
    (await rules('import { x } from "@/features/metadata"\nexport const a = x\n', "src/core/lib/x.ts")).includes(
      "boundaries/element-types"
    )
  )
})

test("layers: app/stores and app/config never import features or modules (boundaries)", async () => {
  for (const file of ["src/app/stores/x.ts", "src/app/config/x.ts"]) {
    assert.ok(
      (await rules('import { x } from "@/features/metadata"\nexport const a = x\n', file)).includes(
        "boundaries/element-types"
      ),
      file
    )
  }
  assert.deepEqual(
    await rules('import { clamp } from "@/core/lib"\nexport const a = clamp(1, 0, 2)\n', "src/app/stores/x.ts"),
    []
  )
})

test("modules: no module imports another; its own files, app/stores and app/router/paths are fine (boundaries)", async () => {
  assert.ok(
    (
      await rules(
        'import { modal } from "@/modules/export"\nexport const a = modal\n',
        "src/modules/import/page.tsx"
      )
    ).includes("boundaries/element-types")
  )
  for (const spec of ["@/modules/import/page", "@/app/stores", "@/app/router/paths"])
    assert.ok(
      !(await rules(`import * as x from "${spec}"\nexport const a = x\n`, "src/modules/import/index.ts")).includes(
        "boundaries/element-types"
      ),
      spec
    )
})

test("shared/components: ui primitives stay pure; a complex component folder may use the global store", async () => {
  const code = 'import { useAppStore } from "@/app/stores"\nexport const a = useAppStore\n'
  for (const file of ["src/shared/components/ui/x.tsx", "src/shared/components/rating/x.tsx"])
    assert.ok((await rules(code, file)).includes("boundaries/element-types"), file)
  assert.ok(!(await rules(code, "src/shared/components/photo-menu/x.tsx")).includes("boundaries/element-types"))
})

test("core/storage: @/shared/i18n is the only shared import; DOM globals allowed (ADR-0020)", async () => {
  const ok =
    'import { t } from "@/shared/i18n"\nimport { errorMessage } from "@/core/lib/error-message"\n' +
    "export const a = [t, errorMessage, document.title]\n"
  assert.ok(!(await rules(ok, "src/core/storage/x.ts")).includes("no-restricted-imports"))
  assert.ok(!(await rules(ok, "src/core/storage/x.ts")).includes("no-restricted-globals"))
  assert.ok(
    (await rules('import { cn } from "@/shared/lib/cn"\nexport const a = cn\n', "src/core/storage/x.ts")).includes(
      "no-restricted-imports"
    )
  )
})

test("features: generated rules forbid deep imports and non-graph edges for migrated features only", async () => {
  const { default: build } = await import("./feature-rules.mjs")
  const graph = { migrated: ["compare"], graph: { compare: ["catalog"], catalog: [], develop: ["compare"] } }
  const linter = new ESLint({ cwd: process.cwd(), overrideConfig: build(graph) })
  const lint = async (spec, file) =>
    (
      await linter.lintText(`import { x } from "${spec}"\nexport const a = x\n`, { filePath: file })
    )[0].messages.map(m => m.ruleId)
  assert.ok(
    !(await lint("@/features/catalog", "src/features/compare/a.ts")).includes("no-restricted-imports"),
    "declared edge is allowed"
  )
  assert.ok(
    (await lint("@/features/develop", "src/features/compare/a.ts")).includes("no-restricted-imports"),
    "edge not in the graph is forbidden"
  )
  assert.ok(
    (await lint("@/features/catalog/lib/x", "src/features/compare/a.ts")).includes("no-restricted-imports"),
    "deep import is forbidden"
  )
  assert.ok(
    !(await lint("@/features/develop", "src/features/unlisted/a.ts")).includes("no-restricted-imports"),
    "unmigrated features are not restricted"
  )
})
