// Valid/invalid cases for the folder-structure rules (rules/structure.ts). Like rules.test.ts it runs the real oxlint
// binary on fixtures in a temp copy of the plugin, with `structure-rules.oxlintrc.json` (only these rules, all on).
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { after, describe, it } from "node:test"

const root = join(import.meta.dirname, "../..")
const oxlint = join(root, "node_modules/.bin/oxlint")
const dirs: string[] = []

/**
 * Lint fixture files in a temp project that shares this repo's structure rules.
 * @param files - Map of repo-relative path to file content (barrels a case needs are listed as files too).
 * @returns Map of path to the sorted rule codes reported.
 */
function lint(files: Record<string, string>): Record<string, string[]> {
  const dir = mkdtempSync(join(tmpdir(), "oxlint-structure-"))
  dirs.push(dir)
  cpSync(join(root, "oxlint"), join(dir, "oxlint"), { recursive: true, filter: s => !s.includes("/tests") })
  for (const [path, code] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), code)
  }
  const run = spawnSync(oxlint, ["-c", "oxlint/structure-rules.oxlintrc.json", "--format", "json", "src"], {
    cwd: dir,
    encoding: "utf8"
  })
  const found = Object.fromEntries(Object.keys(files).map(p => [p, [] as string[]]))
  for (const d of JSON.parse(run.stdout).diagnostics as { filename: string; code: string }[])
    found[d.filename]?.push(d.code)
  return Object.fromEntries(Object.entries(found).map(([p, codes]) => [p, [...new Set(codes)].sort()]))
}

const EXPORT_ALL = "rona(no-export-all)"
const DEEP = "rona(no-deep-import)"
const NAME = "rona(filename-convention)"
const LINES = "rona(max-lines)"
const LOCALES = "rona(locales-import)"
const EMPTY = "export const x = 1\n"
const imp = (spec: string) => `import { x } from "${spec}"\nexport const y = x\n`
const big = (n: number) => Array.from({ length: n }, (_, i) => `export const v${i} = ${i}\n`).join("")

// Barrels and targets the import cases resolve against.
const support: Record<string, string> = {
  "src/shared/helpers/index.ts": 'export { x } from "./grid.helpers"\n',
  "src/shared/helpers/grid.helpers.ts": EMPTY,
  "src/shared/ui/index.ts": 'export { x } from "./Button"\n',
  "src/shared/ui/Button.tsx": EMPTY,
  "src/shared/ui/sub/deeper/leaf.helpers.ts": EMPTY,
  "src/shared/ui/sub/inner.ts": EMPTY,
  "src/shared/ui/sub/deeper/index.ts": EMPTY,
  "src/features/library/index.ts": EMPTY,
  "src/features/library/helpers/index.ts": EMPTY,
  "src/features/library/helpers/a.helpers.ts": EMPTY,
  "src/features/library/hooks/useThing.ts": EMPTY,
  "src/features/library/locales/en.ts": EMPTY,
  "src/core/render/index.ts": EMPTY,
  "src/core/render/helpers/deep.helpers.ts": EMPTY,
  "src/app/i18n/index.ts": EMPTY
}

// [file, code, expected codes (only the structure rules are compared)]
const cases: [string, string, string[]][] = [
  // no-export-all
  ["src/features/library/helpers/bad-all.helpers.ts", 'export * from "./a.helpers"\n', [EXPORT_ALL]],
  ["src/features/library/helpers/ok-named.helpers.ts", 'export { x } from "./a.helpers"\n', []],
  ["src/features/library/tests/ok-all.ts", 'export * from "../helpers"\n', []],
  // no-deep-import
  ["src/features/library/components/bad-deep-rel.ts", imp("../helpers/a.helpers"), [DEEP]],
  ["src/features/library/components/ok-barrel-rel.ts", imp("../helpers"), []],
  ["src/features/library/components/ok-parent-barrel.ts", imp("../../library"), []],
  ["src/features/library/components/ok-same-folder.ts", imp("./ok-barrel-rel"), []],
  ["src/features/library/components/bad-deep-alias.ts", imp("@/shared/helpers/grid.helpers"), [DEEP]],
  ["src/features/library/components/ok-alias-area.ts", imp("@/shared/helpers"), []],
  ["src/features/library/components/ok-alias-sub.ts", imp("@/shared/ui/sub"), []],
  ["src/features/library/components/bad-alias-file.ts", imp("@/shared/ui/sub/inner"), [DEEP]],
  ["src/features/library/components/ok-feature.ts", imp("@/features/library"), []],
  ["src/features/library/components/bad-core-file.ts", imp("@/core/render/helpers/deep.helpers"), [DEEP]],
  ["src/shared/ui/ok-kind-barrel-alias.ts", imp("@/features/library/helpers"), []],
  ["src/shared/ui/sub/index.ts", 'export { x } from "./inner"\nexport { y } from "./deeper/leaf.helpers"\n', []],
  ["src/app/stores/catalog/ok-topic.store.ts", EMPTY, []],
  ["src/app/stores/persistence/bad-kind.service.ts", EMPTY, [NAME]],
  ["src/features/library/components/ok-css.ts", 'import "@/shared/ui/theme.css"\nexport const y = 1\n', []],
  [
    "src/features/library/components/ok-worker.ts",
    'export const w = new URL("./a.worker.ts", import.meta.url)\nimport "../helpers/a.worker"\n',
    []
  ],
  ["src/features/library/components/ok-lazy-page.ts", 'export const p = () => import("../pages/HomePage")\n', []],
  [
    "src/features/library/components/bad-lazy-other.ts",
    'export const p = () => import("../helpers/a.helpers")\n',
    [DEEP]
  ],
  ["src/core/workers/render.worker.ts", imp("../render/helpers/deep.helpers"), []],
  ["src/features/library/tests/ok-deep.ts", imp("../helpers/a.helpers"), []],
  // filename-convention
  ["src/features/library/constants/ok-name.constants.ts", EMPTY, []],
  ["src/features/library/constants/bad-suffix.ts", EMPTY, [NAME]],
  ["src/features/library/constants/old.constant.ts", EMPTY, [NAME]],
  ["src/features/library/helpers/misplaced.constants.ts", EMPTY, [NAME]],
  ["src/features/library/services/ok-name.service.ts", EMPTY, []],
  ["src/features/library/stores/BadCase.store.ts", EMPTY, [NAME]],
  ["src/features/library/hooks/useOk.tsx", EMPTY, []],
  ["src/features/library/hooks/use-bad.ts", EMPTY, [NAME]],
  ["src/features/library/pages/OkPage.tsx", EMPTY, []],
  ["src/features/library/pages/page.tsx", EMPTY, [NAME]],
  ["src/features/library/components/OkComponent.tsx", EMPTY, []],
  ["src/features/library/components/bad-component.tsx", EMPTY, [NAME]],
  ["src/features/library/components/ok-topic.ts", EMPTY, []],
  ["src/features/library/components/BadTopic.ts", EMPTY, [NAME]],
  ["src/features/library/components/ok.worker.ts", EMPTY, []],
  ["src/features/library/ok.config.ts", EMPTY, []],
  ["src/features/library/routes.ts", EMPTY, []],
  ["src/features/library/components/index.tsx", EMPTY, []],
  ["src/features/library/components/Bad.stories.tsx", EMPTY, []],
  // max-lines
  ["src/features/library/helpers/ok-small.helpers.ts", big(250), []],
  ["src/features/library/helpers/bad-big.helpers.ts", big(301), [LINES]],
  ["src/features/library/helpers/ok-comments.helpers.ts", `// c\n/** d */\n${big(299)}`, []],
  ["src/features/library/helpers/webgl-renderer.helpers.ts", big(400), [LINES]], // no exception list left
  ["src/features/library/components/ImageGrid.tsx", big(400), [LINES]],
  ["src/features/library/locales/id.ts", big(400), []], // DATA_EXEMPT
  ["src/core/render/constants/my-shaders.constants.ts", big(400), []], // DATA_EXEMPT
  ["src/core/codecs/x/vendor/lib.ts", big(400), []], // vendor (also ignored by the config)
  ["src/features/library/pages/BigPage.tsx", big(130), [LINES]],
  ["src/features/library/pages/OkPage2Page.tsx", big(100), []],
  // locales-import
  ["src/features/library/components/bad-locale.ts", imp("../locales/en"), [LOCALES]],
  ["src/features/library/components/bad-locale-alias.ts", imp("@/features/library/locales/en"), [LOCALES]],
  ["src/app/i18n/ok-locale.ts", imp("@/features/library/locales/en"), []],
  ["src/features/library/locales/ok-sibling.ts", imp("./en"), []]
]

describe("rona structure rules", () => {
  const result = lint({ ...support, ...Object.fromEntries(cases.map(([p, c]) => [p, c])) })
  for (const [path, , expected] of cases) it(path, () => assert.deepEqual(result[path], [...expected].sort()))
})

after(() => dirs.forEach(d => rmSync(d, { recursive: true, force: true })))
