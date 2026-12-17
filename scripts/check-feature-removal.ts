// Feature-removal check: proves a feature folder can be deleted without editing the app.
// Usage: node scripts/check-feature-removal.ts <feature> [<feature>…]
// For each feature: copy the repo (tar) to a scratch dir (node_modules symlinked), delete src/{features,modules}/<feature>,
// then run bun check, lint, check:cycles, check:i18n and the bun tests (binaries only, see STEPS) in the copy and report pass/fail per step.
// Out of scope: welcome, library and develop. They are the core screens (routes.ts of the store views `welcome`,
// `library`, `develop`; the router, the store and the shell require them), so removing them is not a supported change.
// Heavy: run through the machine lock, e.g. `../scripts/fulltest.sh a6 node scripts/check-feature-removal.ts <feature>`.
// The `check:cycles`, `lint` and similar steps may already fail on the untouched repo; compare with `--baseline`
// (runs the same steps on an unmodified copy first) when a failure needs to be attributed.
import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { join, resolve } from "node:path"

const CORE = new Set(["welcome", "library", "develop"])
const SCRATCH = process.env.REMOVAL_SCRATCH ?? join(homedir(), ".cache", "rona-feature-removal")
// Binaries are called directly (what each package.json script runs): the copy has a symlinked node_modules.
const STEPS: [string, string[]][] = [
  ["bun check", ["bun", "check", "--no-script", "-b"]],
  ["lint", ["node_modules/.bin/oxlint", "--deny-warnings", "--report-unused-disable-directives"]],
  ["check:cycles", ["bun", "scripts/check-cycles.ts"]],
  [
    "check:i18n",
    [
      "bash",
      "-c",
      "node scripts/check-i18n-literals.ts && node scripts/check-i18n-keys.ts && node scripts/check-i18n-glossary.ts"
    ]
  ],
  ["bun test", ["bun", "test", "--parallel=2", "src", "mcp"]]
]
const EXCLUDES = ["node_modules", "dist", "coverage", "graphify-out", "test-results", "playwright-report", ".git"]

process.chdir(resolve(import.meta.dirname, ".."))
const args = process.argv.slice(2)
const baseline = args.includes("--baseline")
const features = args.filter(a => !a.startsWith("--"))
if (features.length === 0) {
  console.error("usage: node scripts/check-feature-removal.ts [--baseline] <feature> [<feature>…]")
  process.exit(2)
}

/**
 * Runs a command and returns whether it passed.
 * @param cmd - The command and its arguments.
 * @param cwd - The directory to run in.
 * @param tail - Print the last lines of output when it failed.
 * @returns True when the exit status is 0.
 */
function run(cmd: string[], cwd: string, tail = false): boolean {
  const r = spawnSync(cmd[0], cmd.slice(1), { cwd, encoding: "utf8", maxBuffer: 1 << 28 })
  if (r.status !== 0 && tail) console.log(`${r.stdout}${r.stderr}`.trim().split("\n").slice(-25).join("\n"))
  return r.status === 0
}

/**
 * Copies the repo into a scratch dir and links node_modules.
 * @param dir - The scratch directory (recreated).
 */
function copyRepo(dir: string): void {
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  // tar, not rsync: it is on every machine. Excludes match at the repo root only.
  const ok = run(
    ["tar", "-c", ...EXCLUDES.map(e => `--exclude=./${e}`), "-f", `${dir}.tar`, "."],
    process.cwd(),
    true
  )
  if (!ok || !run(["tar", "-x", "-f", `${dir}.tar`, "-C", dir], process.cwd(), true))
    throw new Error("copy failed")
  rmSync(`${dir}.tar`)
  symlinkSync(resolve("node_modules"), join(dir, "node_modules"))
}

/**
 * Shim for a hand-listed i18n catalogue (`src/app/i18n/{en,id}.ts` importing each feature's messages): drops the removed
 * feature's import and spread. A no-op once the catalogue is discovered by glob.
 * @param dir - The copy.
 * @param feature - The removed feature.
 */
function dropHandListedMessages(dir: string, feature: string): void {
  for (const f of ["en", "id"]) {
    const file = join(dir, "src/app/i18n", `${f}.ts`)
    if (!existsSync(file)) continue
    let src = readFileSync(file, "utf8")
    const m = new RegExp(
      String.raw`^import \{ \w+ as (\w+) \} from "@/(?:modules|features)/${feature}/.*\n`,
      "m"
    ).exec(src)
    if (!m) continue
    src = src.replace(m[0], "").replace(new RegExp(String.raw`^\s*\.\.\.${m[1]},?\n`, "m"), "")
    writeFileSync(file, src)
  }
}

/**
 * Runs every step in a copy.
 * @param dir - The copy.
 * @returns Pass/fail per step.
 */
function runSteps(dir: string): Record<string, boolean> {
  const out: Record<string, boolean> = {}
  for (const [name, cmd] of STEPS) {
    out[name] = run(cmd, dir, true)
    console.log(`  ${out[name] ? "PASS" : "FAIL"}  ${name}`)
  }
  return out
}

let failed = false
if (baseline) {
  const dir = join(SCRATCH, "removal-baseline")
  console.log("baseline (nothing removed)")
  copyRepo(dir)
  runSteps(dir)
}
for (const feature of features) {
  if (CORE.has(feature)) {
    console.log(`${feature}: skipped, a core screen (see the header)`)
    continue
  }
  const dir = join(SCRATCH, `removal-${feature}`)
  console.log(`\nremove ${feature}`)
  copyRepo(dir)
  const roots = ["features", "modules"].map(r => join(dir, "src", r, feature)).filter(existsSync)
  if (roots.length === 0) {
    console.log(`  no src/{features,modules}/${feature} folder`)
    failed = true
    continue
  }
  for (const r of roots) rmSync(r, { recursive: true, force: true })
  dropHandListedMessages(dir, feature)
  if (Object.values(runSteps(dir)).includes(false)) failed = true
}
process.exit(failed ? 1 : 0)
