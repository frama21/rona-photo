// One check per guard: each must fail on a deliberate violation (SRS-ARC-013, -005, NFR-005).
import test from "node:test"
import assert from "node:assert/strict"
import { asChildUses, findViolations, pkgName } from "./check-deps.ts"
import { findCycles, importsOf, newCycles } from "./check-cycles.ts"
import { doubleQuoted } from "./css-quotes.ts"
import { missingChunks, overBudget } from "./check-size.ts"
import { layoutProblems } from "./check-layout.ts"
import { roleOf, violations } from "./separation-rules.ts"
import { regressions as separationRegressions } from "./check-separation.ts"
import { countLiterals, regressions as tokenRegressions } from "./check-tokens.ts"
import { contrast, failures, tokensOf } from "./check-contrast.ts"
import { findLiterals, regressions as i18nRegressions } from "./check-i18n-literals.ts"
import { glossaryViolations, messagesOf, styleViolations, untranslated } from "./check-i18n-glossary.ts"
import { modelProblems } from "./check-models.ts"
import { MODELS, sha256 } from "./build-model-manifest.ts"
import { checkHeaders, checkCrossOriginIsolation, checkModelBytes, modelAssetUrl } from "./verify-deployment.ts"
import { adrProblems } from "./check-adr.ts"
import { keysOf, problems as keyProblems, usedIn } from "./check-i18n-keys.ts"
import { parseSources } from "./ts-parse.ts"

test("deps: new Radix/TanStack package is flagged, baselined one is not", () => {
  const base = ["@radix-ui/react-dialog"]
  assert.deepEqual(findViolations(["@radix-ui/react-dialog", "react"], base), [])
  assert.deepEqual(findViolations(["@radix-ui/react-menubar", "@tanstack/react-query", "radix-ui"], base), [
    "@radix-ui/react-menubar",
    "@tanstack/react-query",
    "radix-ui"
  ])
})

test("deps: pkgName handles scopes, subpaths and aliases", () => {
  assert.equal(pkgName("@radix-ui/react-slot/dist/x"), "@radix-ui/react-slot")
  assert.equal(pkgName("react/jsx-runtime"), "react")
  assert.equal(pkgName("./local"), null)
  assert.equal(pkgName("@/shared/services/catalog"), null)
})

test("cycles: what counts as an import of another module", () => {
  const code = `import type { A } from "./types-only"
import { type B, c } from "./mixed"
import "./side-effect"
export * from "./all"
export type { D } from "./export-type"
export { e } from "./export-value"
const lazy = () => import("./lazy")
type F = import("./in-a-type").F`
  assert.deepEqual(importsOf("a.ts", code).sort(), [
    "./all",
    "./export-value",
    "./lazy",
    "./mixed",
    "./side-effect"
  ])
})

test("cycles: found through any length, each reported once", () => {
  const graph = {
    "a.ts": ["b.ts"],
    "b.ts": ["c.ts"],
    "c.ts": ["a.ts", "d.ts"],
    "d.ts": ["d.ts"],
    "e.ts": ["a.ts"]
  }
  assert.deepEqual(findCycles(graph), [["a.ts", "b.ts", "c.ts"], ["d.ts"]])
})

test("cycles: only cycles outside the baseline fail", () => {
  assert.deepEqual(newCycles([["a", "b"]], ["a > b"]), [])
  assert.deepEqual(
    newCycles(
      [
        ["a", "b"],
        ["c", "d"]
      ],
      ["a > b"]
    ),
    ["c > d"]
  )
})

test("size: chunk over budget is reported", () => {
  assert.deepEqual(overBudget({ index: 100 }, { index: 100 }), [])
  assert.equal(overBudget({ index: 101 }, { index: 100 }).length, 1)
  // A budgeted chunk that disappeared (renamed) fails instead of going unchecked.
  assert.deepEqual(missingChunks({ index: 1 }, { index: 100 }), [])
  assert.equal(missingChunks({}, { develop: 100 }).length, 1)
})

import { overGate } from "./check-perf.ts"
test("perf: a metric over its gate is reported", () => {
  const r = {
    coldLoad: { lcpMs: 3000, clsMax: 0 },
    open10kToGridMs: 100,
    gridScroll: { frameP95: 10, maxItemNodes: 36 },
    heapMB: 50
  }
  assert.deepEqual(overGate(r, { lcpMs: 2900, cls: 0.02 }), ["lcpMs: 3000 > 2900"])
  assert.deepEqual(overGate(r, { lcpMs: 3500 }), [])
})

import { findLeaks, swProblems } from "./check-dist.ts"
test("dist: a bundle containing dev-only markers is reported", () => {
  const files = [
    { name: "ok.js", text: "console.log('fine')" },
    { name: "leak.js", text: 'const n = "DEMO_0001.jpg"' }
  ]
  assert.deepEqual(findLeaks(files), ["leak.js"])
})

import { codeLines, sizeViolations, resolved } from "./check-file-size.ts"
test("file size: new oversized files and growth of baselined ones fail; shrunk ones are reported", () => {
  const baseline = { "a.ts": 500 }
  assert.deepEqual(sizeViolations({ "a.ts": 500, "b.ts": 300 }, baseline), [])
  assert.equal(sizeViolations({ "a.ts": 501 }, baseline).length, 1)
  assert.equal(sizeViolations({ "c.ts": 401 }, baseline).length, 1)
  assert.deepEqual(resolved({ "a.ts": 399 }, baseline), ["a.ts"])
})

test("file size: blank lines and comments are not code", () => {
  const text = "/**\n * Doc.\n * @param a - A.\n */\nexport function f(a) {\n\n  // why\n  return a\n}\n"
  assert.equal(codeLines(text), 3)
})

test("layout: only app, features, core and shared at the top of src/, and every feature has an entry", () => {
  assert.deepEqual(layoutProblems({ topLevel: ["app", "features", "core", "shared"], features: { a: true } }), [])
  assert.equal(layoutProblems({ topLevel: ["app", "modules"], features: {} }).length, 1)
  assert.equal(layoutProblems({ topLevel: ["app"], features: { a: false } }).length, 1)
})

test("layout: a core test lives in its module's unit-test, integration-test or e2e-test folder", () => {
  const found = (coreTests: string[]) => layoutProblems({ topLevel: ["core"], features: {}, coreTests })
  assert.deepEqual(
    found([
      "src/core/edit/tests/unit-test/helpers/a.test.ts",
      "src/core/export/tests/integration-test/b.test.ts",
      "src/core/project/tests/e2e-test/c.spec.ts"
    ]),
    []
  )
  assert.equal(found(["src/core/tests/unit-test/helpers/a.test.ts"]).length, 1) // the old single folder
  assert.equal(found(["src/core/edit/helpers/a.test.ts"]).length, 1)
  assert.equal(found(["src/core/edit/tests/a.test.ts"]).length, 1)
})

test("tokens: colour literals are counted per file and a new one fails", () => {
  assert.equal(countLiterals('className="bg-accent text-fg"'), 0)
  assert.equal(countLiterals('style={{ color: "#ff0000", background: "rgb(0 0 0 / .3)", x: "hsl(1 2% 3%)" }}'), 3)
  assert.equal(countLiterals('href="#/library" id="#main-content"'), 0)
  assert.deepEqual(tokenRegressions({ "a.tsx": 2 }, { "a.tsx": 2 }), [])
  assert.equal(tokenRegressions({ "a.tsx": 3, "b.tsx": 1 }, { "a.tsx": 2 }).length, 2)
})

test("contrast: WCAG ratios are computed and a failing pair is reported", () => {
  assert.equal(contrast("#000000", "#ffffff").toFixed(2), "21.00")
  assert.equal(contrast("#777777", "#777777"), 1)
  assert.deepEqual(
    failures({ "--fg": "#1d1d1d", "--surface-1": "#fafafa" }, "t").filter(m => m.includes("--fg on --surface-1")),
    []
  )
  assert.ok(
    failures({ "--fg": "#cccccc", "--surface-1": "#fafafa" }, "t").some(m => m.includes("--fg on --surface-1"))
  )
  assert.deepEqual(tokensOf(":root {\n  --a: #123456;\n  --b: var(--a);\n  }\n", ":root"), { "--a": "#123456" })
})

test("deps: asChild as a JSX prop is flagged; prose and identifiers are not", () => {
  assert.equal(asChildUses("<TooltipTrigger asChild><Button /></TooltipTrigger>"), 1)
  assert.equal(asChildUses('<Trigger className="x" asChild onClick={f}>'), 1)
  assert.equal(asChildUses("// never `asChild`, use render\nconst a = 1"), 0)
  assert.equal(asChildUses("<Trigger render={<Button />} />"), 0)
})

test("i18n: JSX text and text attributes are flagged, catalogue calls and symbols are not", async () => {
  assert.equal((await findLiterals("<Button>Save</Button>")).length, 1)
  assert.equal((await findLiterals('<Button aria-label="Close" title={"Hide"} />')).length, 2)
  assert.equal((await findLiterals('<Button>{t("a.b")}</Button>')).length, 0)
  assert.equal(
    (await findLiterals('<span>—</span><span>&times;</span><Icon aria-label={t("x.y")} className="Foo Bar" />'))
      .length,
    0
  )
  assert.equal(i18nRegressions({ "a.tsx": 2 }, { "a.tsx": 2 }).length, 0)
  assert.equal(i18nRegressions({ "a.tsx": 3 }, { "a.tsx": 2 }).length, 1)
})

test("i18n: missing, extra and unused catalogue keys are flagged; template prefixes count as used", () => {
  const used = usedIn('t("a.one"); t(`lang.${l}`); const k = "c.static"')
  assert.deepEqual(
    keyProblems(["a.one", "lang.en", "lang.id", "c.static"], ["a.one", "lang.en", "lang.id", "c.static"], used),
    []
  )
  assert.equal(keyProblems(["a.one", "b.two"], ["a.one"], used).length, 2) // b.two: missing in id + unused
  assert.equal(keyProblems(["a.one"], ["a.one", "x.y"], used).length, 1)
  assert.deepEqual(keysOf('  "a.one": "A",\n  "b.two": "B"'), ["a.one", "b.two"])
})

test("swProblems: a worker that claims clients or lacks the caches is rejected; the message-driven one passes", () => {
  const good =
    'rona-ai-assets rona-wasm cleanupOutdatedCaches self.addEventListener("message",e=>{e.data.type==="SKIP_WAITING"&&self.skipWaiting()})'
  assert.deepEqual(swProblems(good), [])
  assert.ok(swProblems(good + " clientsClaim()").length > 0)
  assert.ok(swProblems("cleanupOutdatedCaches SKIP_WAITING").length > 0)
})

test("i18n literal scanner sees object copy, nested conditionals and templates, and honours the escape hatches", async () => {
  assert.equal((await findLiterals('const item = { label: "Rotate left" }', "x.ts")).length, 1)
  assert.equal((await findLiterals('const toast = { title: "Saved", description: "Done" }', "x.ts")).length, 2)
  // A .ts generic arrow is not JSX text.
  assert.equal(
    (await findLiterals("export const f = <T>(p: Promise<T>): Promise<T | null> => p", "x.ts")).length,
    0
  )
  // An engine label in a split-out label table (*.constants.ts) is rendered through labelOf.
  assert.equal((await findLiterals(`export const TOOLS = [{ label: "Exposure" }]`, "x.constants.ts")).length, 0)
  assert.equal((await findLiterals('<p>{a ? "One" : b ? "Two" : "Three"}</p>')).length, 3)
  assert.equal((await findLiterals("<p>{`Import ${n} photos`}</p>")).length, 1)
  assert.equal((await findLiterals("<p>{`${n}%`}</p>")).length, 0) // no words
  assert.equal((await findLiterals('<span>{k ? "Ctrl" : "Alt"}</span>')).length, 0) // key caps are the same in every language
  assert.equal((await findLiterals('const m = { label: "Odd" } // i18n-ignore: explained', "x.ts")).length, 0)
  assert.equal((await findLiterals('const m = { key: "exposure" }', "x.ts")).length, 0) // not a copy property
})

test("glossary guard: a term must keep its Indonesian word; untranslated messages must be on the reviewed list; style rules", () => {
  const terms = [{ en: "Export", id: "Ekspor" }]
  const en = { a: "Export photos", b: "Export failed for {export}" }
  assert.deepEqual(glossaryViolations(en, { a: "Ekspor foto", b: "Gagal {export}" }, terms), [
    '"b": "Export failed for {export}" has "Export", but the Indonesian text lacks "Ekspor": "Gagal {export}"'
  ])
  assert.deepEqual(untranslated({ a: "Detail", b: "Save" }, { a: "Detail", b: "Simpan" }, []), ["a"])
  assert.deepEqual(untranslated({ a: "Detail" }, { a: "Detail" }, ["a"]), [])
  assert.equal(styleViolations({ a: "Suntingan Anda tersimpan", b: "Suntinganmu tersimpan" }).length, 1)
  assert.deepEqual(messagesOf('"k": "v",\n"l":\n  "w",'), { k: "v", l: "w" })
})

test("model manifest guard: green on a correct manifest; flags a size/hash mismatch, a missing entry, missing licence, and a CC-BY model without its README credit (SRS-FTR-050/052)", () => {
  const bytesOf = Object.fromEntries(MODELS.map((m, i) => [`${m.name}.onnx`, Buffer.from(`content-${i}`)]))
  const read = (f: string) => bytesOf[f.split("/").pop()!]
  const goodManifest = {
    models: Object.fromEntries(
      MODELS.map(m => [
        m.name,
        {
          size: bytesOf[`${m.name}.onnx`].length,
          sha256: sha256(bytesOf[`${m.name}.onnx`]),
          licence: m.licence,
          attribution: m.attribution,
          credit: m.credit,
          version: 1
        }
      ])
    )
  }
  const readme = MODELS.map(m => m.credit ?? "").join(" ")
  assert.deepEqual(modelProblems(goodManifest, read, readme), [])

  const ccModel = MODELS.find(m => m.licence.startsWith("CC-BY"))!
  const badManifest = globalThis.structuredClone(goodManifest)
  delete badManifest.models[MODELS[0].name]
  badManifest.models[MODELS[1].name].size = 999999
  badManifest.models[ccModel.name].credit = "Someone Else"
  const bad = modelProblems(badManifest, read, "")
  assert.ok(bad.some(b => b.includes(`${MODELS[0].name}: missing from the manifest`)))
  assert.ok(bad.some(b => b.includes(`${MODELS[1].name}: size`)))
  assert.ok(bad.some(b => b.includes(`${ccModel.name}: the CC-BY credit`)))
})

test("post-deploy verification (SRS-NFR-019): headers, isolation and model bytes each catch drift", () => {
  const good = new Map([
    ["Cross-Origin-Opener-Policy", "same-origin"],
    ["Cross-Origin-Embedder-Policy", "require-corp"],
    ["Cross-Origin-Resource-Policy", "cross-origin"],
    ["X-Content-Type-Options", "nosniff"],
    ["Referrer-Policy", "no-referrer"],
    ["X-Frame-Options", "DENY"],
    [
      "Permissions-Policy",
      "camera=(), microphone=(), geolocation=(), usb=(), serial=(), bluetooth=(), hid=(), payment=(), browsing-topics=()"
    ],
    ["Content-Security-Policy-Report-Only", "require-trusted-types-for 'script'"],
    ["Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload"]
  ])
  assert.deepEqual(checkHeaders(good), [])
  assert.deepEqual(checkCrossOriginIsolation(good), [])

  const missingHsts = new Map(good)
  missingHsts.delete("Strict-Transport-Security")
  assert.ok(checkHeaders(missingHsts).some(p => p.includes("Strict-Transport-Security")))

  const weakened = new Map(good)
  weakened.set("Cross-Origin-Embedder-Policy", "unsafe-none")
  assert.ok(checkHeaders(weakened).some(p => p.includes("Cross-Origin-Embedder-Policy")))
  assert.ok(checkCrossOriginIsolation(weakened).length > 0)

  const bytes = Buffer.from("known model bytes")
  const entry = { size: bytes.length, sha256: sha256(bytes) }
  assert.deepEqual(checkModelBytes("known", bytes, entry), [])
  assert.ok(checkModelBytes("known", Buffer.from("tampered"), entry).length > 0)
  assert.ok(checkModelBytes("missing", bytes, undefined)[0].includes("no manifest entry"))
})

test("ADR/doc ownership guard (SRS-ARC-018): a structural change needs a docs/ADR change alongside it", () => {
  assert.deepEqual(adrProblems(["src/features/export/services/export.service.ts", "docs/SDD.md"]), [])
  assert.deepEqual(adrProblems(["README.md", "docs/Security.md"]), [])
  assert.deepEqual(adrProblems(["src/features/export/services/export.service.ts"]), []) // not structural, no doc needed

  const bad = adrProblems(["src/core/entities/masks/helpers/hydrate.helpers.ts", "oxlint/plugin.js"])
  assert.equal(bad.length, 1)
  assert.match(bad[0], /src\/core\/entities\/masks\/helpers\/hydrate\.helpers\.ts/)
  assert.match(bad[0], /oxlint\/plugin\.js/)
})

test("separation: a file's role comes from its name, and it may only hold that role's kinds (ADR-0021)", async () => {
  assert.equal(roleOf("src/features/x/pages/XPage.tsx"), "view")
  assert.equal(roleOf("src/features/x/components/Foo.tsx"), "component")
  assert.equal(roleOf("src/features/x/helpers/a.helpers.ts"), "helper")
  assert.equal(roleOf("src/features/x/index.ts"), null)
  assert.equal(roleOf("src/features/x/lib/a.ts"), "unclassified")
  const mixed =
    "const LIMIT = 3\ninterface P { a: number }\nfunction fmt(n: number) { return n }\nexport function Foo(p: P) { return <b>{fmt(LIMIT)}</b> }\n"
  const v = await violations("src/features/x/components/Foo.tsx", mixed)
  assert.equal(v.length, 3)
  assert.deepEqual(
    await violations(
      "src/features/x/components/Foo.tsx",
      'export function Foo() { return <b /> }\nFoo.displayName = "Foo"\n'
    ),
    []
  )
  assert.deepEqual(
    await violations(
      "src/features/x/constants/a.constants.ts",
      "export const A = 1\nexport const B = { a: [1] } as const\n"
    ),
    []
  )
  const view = "export function Page() { const [a] = useState(0); return <Foo a={a} /> }\n"
  assert.ok((await violations("src/features/x/pages/XPage.tsx", view)).some(m => m.includes("hook call useState")))
  assert.deepEqual(
    await violations("src/features/x/pages/XPage.tsx", "export function Page() { return <Foo /> }\n"),
    []
  )
  assert.deepEqual(separationRegressions({ a: 2, b: 1 }, { a: 2 }), ["b: 1 violation(s), baseline 0"])
})

test("separation: an empty Map/Set is service state; one filled with data is a constant", async () => {
  assert.deepEqual(
    await violations(
      "src/x/services/a.service.ts",
      "const cache = new Map()\nexport function get() { return cache }\n"
    ),
    []
  )
  assert.equal(
    (
      await violations(
        "src/x/components/Avatar.tsx",
        'const EXT = new Set(["jpg"])\nexport function Avatar() { return null }\n'
      )
    ).length,
    1
  )
  // An empty `{}` / `[]` filled at runtime is state too, not a constant.
  assert.deepEqual(
    await violations("src/x/services/b.service.ts", "const timers: Record<string, number> = {}\n"),
    []
  )
  assert.equal((await violations("src/x/constants/b.constants.ts", "export const items = []\n")).length, 1)
  assert.deepEqual(await violations("src/x/constants/b.constants.ts", "export const NONE = {}\n"), [])
  // A lower-case object of functions is a service facade; a SCREAMING_CASE table of formatters stays a constant.
  assert.deepEqual(
    await violations("src/x/services/d.service.ts", "export const storage = { read() { return 1 } }\n"),
    []
  )
  assert.deepEqual(
    await violations("src/x/constants/d.constants.ts", "export const FORMAT = { pct: (v: number) => v }\n"),
    []
  )
  // A service may run module-load setup; a helper may not.
  assert.deepEqual(await violations("src/x/services/c.service.ts", "onSwitch(() => undefined)\n"), [])
  assert.equal((await violations("src/x/helpers/c.helpers.ts", "onSwitch(() => undefined)\n")).length, 1)
})

test("post-deploy verification takes each model's address from the built assets", () => {
  const assets = ["denoise-Ab_1-x2Z.onnx", "auto-enhance-cnn-09ae2ec4.onnx", "denoise-12345678.js"]
  assert.equal(modelAssetUrl("https://x", "denoise", assets), "https://x/assets/denoise-Ab_1-x2Z.onnx")
  assert.equal(
    modelAssetUrl("https://x", "auto-enhance-cnn", assets),
    "https://x/assets/auto-enhance-cnn-09ae2ec4.onnx"
  )
  assert.equal(modelAssetUrl("https://x", "u2netp", assets), null)
})

test("ts-parse: text and node positions are those of the given source, also after a byte order mark", async () => {
  const text = '\uFEFF// é😀\nexport const a = "é"'
  const [tree] = await parseSources([{ file: "a.ts", text }])
  assert.equal(tree.text, text)
  assert.equal(tree.statements[0].getText(), 'export const a = "é"')
})

test("css quotes: single quotes in custom property values become double, the rest is left alone", () => {
  const css = `:root {
  --font: 'Inter Variable', system-ui;
  --img:
    url('a.png');
  --say: 'a "quoted" word';
}
.a--b:hover { color: red; }`
  assert.equal(
    doubleQuoted(css),
    `:root {
  --font: "Inter Variable", system-ui;
  --img:
    url("a.png");
  --say: 'a "quoted" word';
}
.a--b:hover { color: red; }`
  )
})

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { spawnSync } from "node:child_process"
import {
  byArea,
  executableLines,
  isCounted,
  parseLcov,
  regressions as coverageRegressions,
  withMissing
} from "./check-coverage.ts"

const LCOV = `TN:
SF:/repo/src/core/edit/a.ts
DA:1,3
DA:2,0
DA:3,1
LF:3
LH:2
end_of_record
SF:src/app/stores/s.ts
DA:1,0
DA:2,0
LF:2
LH:0
end_of_record
SF:/repo/src/core/edit/tests/unit-test/a.test.ts
DA:1,1
end_of_record
SF:/repo/mcp/server.ts
DA:1,1
end_of_record
`

test("coverage: lcov is parsed per file with repo-relative paths, excluded and non-src files dropped", () => {
  assert.deepEqual(parseLcov(LCOV, "/repo"), {
    "src/core/edit/a.ts": { total: 3, covered: 2 },
    "src/app/stores/s.ts": { total: 2, covered: 0 }
  })
})

test("coverage: the exclusions equal the old vitest config, plus type-only modules (no runtime code)", () => {
  for (const p of [
    "src/app/services/init.service.ts",
    "src/app/main.tsx",
    "src/a/b.test.tsx",
    "src/a/__tests__/b.ts",
    "src/a/tests/unit-test/b.ts",
    "src/test/setup.ts",
    "src/a/types.d.ts",
    "src/a/index.ts",
    "src/core/render/types/tile.types.ts"
  ])
    assert.equal(isCounted(p), false, p)
  for (const p of ["src/a/b.ts", "src/a/b.tsx", "src/a/index.tsx", "src/app/services/other.service.ts"])
    assert.equal(isCounted(p), true, p)
})

test("coverage: executable lines skip blanks, comments, imports and type-only lines", () => {
  const text = `import { a } from "./a"
export type { B } from "./b"
/** Doc. */
// why
type T = { x: number }
export interface I {
}

/*
 * block
 */
export const f = () => {
  return 1
}
`
  assert.equal(executableLines(text), 2)
})

test("coverage: a source file no test loaded counts as fully uncovered, loaded ones are kept", () => {
  const files = { "src/core/edit/a.ts": { total: 3, covered: 2 } }
  const sources = {
    "src/core/edit/a.ts": "x\ny\nz\nw\n",
    "src/core/edit/b.ts": "import x from 'x'\n\nexport const b = 1\nexport const c = 2\n",
    "src/core/edit/b.test.ts": "test()\n",
    "src/core/edit/index.ts": "export * from './b'\n"
  }
  assert.deepEqual(withMissing(files, sources), {
    "src/core/edit/a.ts": { total: 3, covered: 2 },
    "src/core/edit/b.ts": { total: 2, covered: 0 }
  })
})

test("coverage: a checkout directory named like a source folder (/app) does not corrupt the paths", () => {
  const parsed = parseLcov("SF:/app/src/app/stores/s.ts\nDA:1,1\nDA:2,0\nend_of_record\n", "/app")
  assert.deepEqual(Object.keys(parsed), ["src/app/stores/s.ts"])
  assert.deepEqual(byArea(parsed, "/app").stores, 50)
})

test("coverage: area aggregation sums lines per area, first matching area wins, unmatched go to other", () => {
  const files = {
    "/repo/src/shared/hooks/use-x.ts": { total: 10, covered: 5 },
    "src/app/stores/s.ts": { total: 10, covered: 10 },
    "src/core/edit/a.ts": { total: 3, covered: 2 },
    "src/core/storage/db.ts": { total: 4, covered: 4 },
    "src/features/x/components/Y.tsx": { total: 10, covered: 6 },
    "src/features/x/x.service.ts": { total: 10, covered: 1 },
    "src/misc.ts": { total: 2, covered: 1 }
  }
  assert.deepEqual(byArea(files, "/repo"), {
    hooks: 50,
    stores: 100,
    engine: 66.7,
    "shared-lib": 100,
    ui: 60,
    "feature-logic": 10,
    other: 50
  })
})

test("coverage: an area below its baseline fails, within the slack or above passes", () => {
  assert.deepEqual(coverageRegressions({ ui: 35 }, { ui: 35 }), [])
  assert.deepEqual(coverageRegressions({ ui: 34.8 }, { ui: 35 }), [])
  assert.equal(coverageRegressions({ ui: 34 }, { ui: 35 }).length, 1)
  assert.equal(coverageRegressions({}, { ui: 35 }).length, 1)
})

test("coverage: the CLI exits 1 on a regression and --update rewrites the baseline", () => {
  const dir = mkdtempSync(join(tmpdir(), "cov-"))
  try {
    mkdirSync(join(dir, "coverage"))
    mkdirSync(join(dir, "scripts"))
    mkdirSync(join(dir, "src/core"), { recursive: true })
    writeFileSync(join(dir, "src/core/a.ts"), "export const a = 1\nexport const b = 2\n")
    writeFileSync(join(dir, "src/core/never-loaded.ts"), "export const c = 3\nexport const d = 4\n")
    writeFileSync(join(dir, "coverage/lcov.info"), `SF:src/core/a.ts\nDA:1,1\nDA:2,1\nend_of_record\n`)
    writeFileSync(join(dir, "scripts/coverage-baseline.json"), JSON.stringify({ engine: 100 }))
    const run = (...args: string[]) =>
      spawnSync("bun", [join(import.meta.dirname, "check-coverage.ts"), ...args], { cwd: dir, encoding: "utf8" })
    const check = run() // never-loaded.ts drags engine to 50 %
    assert.equal(check.status, 1)
    assert.match(check.stdout, /coverage engine\s+50%/)
    assert.equal(run("--update").status, 0)
    assert.equal(run().status, 0)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
