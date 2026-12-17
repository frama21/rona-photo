import { describe, it, expect } from "bun:test"
import { formatReleaseDate, nodeKey, parseChangelog, parseInline, tabTarget } from "../../../helpers"
import { CHANGELOG_RAW } from "../../../constants"

const DOC = `# Changelog

## [Unreleased]

Intro line one
continues here.

### Added

- **Bold** and *soft* and \`code\` with [a link](https://x.dev/a).
  wrapped part
  - nested one
- second snake_case_name

## [1.0.0] - 2026-01-02

### Fixed

- done
`

describe("parseChangelog", () => {
  const r = parseChangelog(DOC)
  it("reads releases, dates and the intro", () => {
    expect(r.map(x => [x.version, x.date])).toEqual([
      ["Unreleased", null],
      ["1.0.0", "2026-01-02"]
    ])
    expect(r[0].intro).toEqual([{ kind: "text", text: "Intro line one continues here." }])
  })
  it("reads groups, nesting and wrapped lines", () => {
    const [a, b] = r[0].groups[0].bullets
    expect(a.children).toHaveLength(1)
    expect(JSON.stringify(a.inline)).toContain("wrapped part")
    expect(b.inline).toEqual([{ kind: "text", text: "second snake_case_name" }])
  })
  it("parses the real CHANGELOG.md", () => {
    const real = parseChangelog(CHANGELOG_RAW)
    expect(real[0].version).toMatch(/^(Unreleased|\d+\.\d+\.\d+)$/)
    expect(real[0].groups.length).toBeGreaterThan(0)
    expect(real.length).toBeGreaterThan(3)
  })
})

describe("parseInline", () => {
  it("only gives https links an href", () => {
    expect(parseInline("[a](javascript:alert(1))")[0]).toMatchObject({ kind: "link", href: null })
    expect(parseInline("[a](https://x.dev)")[0]).toMatchObject({ kind: "link", href: "https://x.dev" })
  })
  it("never treats markup as html", () => {
    expect(parseInline("<b>x</b>")).toEqual([{ kind: "text", text: "<b>x</b>" }])
  })
})

describe("formatReleaseDate", () => {
  it("writes a release date as short month, day and year, whatever the local time zone", () => {
    expect(formatReleaseDate("2026-09-30")).toBe("Sep 30, 2026")
    expect(formatReleaseDate("2026-01-01")).toBe("Jan 1, 2026")
  })
})

describe("nodeKey", () => {
  it("gives a node the same key every time and different nodes different keys", () => {
    const a = { kind: "text" }
    const b = { kind: "text" }
    expect(nodeKey(a)).toBe(nodeKey(a))
    expect(nodeKey(a)).not.toBe(nodeKey(b))
  })
})

describe("tabTarget", () => {
  it("steps with the arrows (wrapping), jumps with Home and End, and ignores other keys", () => {
    expect(tabTarget("ArrowDown", 1, 3)).toBe(2)
    expect(tabTarget("ArrowRight", 3, 3)).toBe(0)
    expect(tabTarget("ArrowUp", 0, 3)).toBe(3)
    expect(tabTarget("ArrowLeft", 2, 3)).toBe(1)
    expect(tabTarget("Home", 2, 3)).toBe(0)
    expect(tabTarget("End", 0, 3)).toBe(3)
    expect(tabTarget("a", 0, 3)).toBeNull()
  })
})
