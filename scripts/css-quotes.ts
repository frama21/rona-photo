// `bun fmt` leaves single quotes inside the value of a CSS custom property (`--x: 'a'`); everywhere else it writes double
// quotes, as `[fmt]` in bunfig.toml asks. This finishes the job: `bun run format` rewrites them, the pre-commit hook refuses them.
//   node scripts/css-quotes.ts [--check] [files…]     no files: every tracked CSS file outside design-system/
import { execFileSync } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"

/**
 * The CSS with custom property strings in double quotes. A string that holds a double quote keeps its single quotes.
 * @param css - A style sheet.
 * @returns The same sheet, rewritten.
 */
export function doubleQuoted(css: string): string {
  return css.replace(
    /([{;]\s*--[\w-]+\s*:)([^;{}]*)/g,
    (_, name: string, value: string) => name + value.replace(/'([^'"\n]*)'/g, '"$1"')
  )
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2)
  const check = args.includes("--check")
  const given = args.filter(a => a !== "--check")
  const files = given.length
    ? given
    : execFileSync("git", ["ls-files", "*.css", ":!design-system"], { encoding: "utf8" }) // NOSONAR: dev/CI script, git resolved from PATH
        .split("\n")
        .filter(Boolean)
  const wrong = files.filter(f => {
    const css = readFileSync(f, "utf8")
    const fixed = doubleQuoted(css)
    if (fixed === css) return false
    if (!check) writeFileSync(f, fixed)
    return true
  })
  if (check && wrong.length) {
    console.error("FAIL single-quoted CSS custom properties (run `bun run format`):\n  " + wrong.join("\n  "))
    process.exit(1)
  }
}
