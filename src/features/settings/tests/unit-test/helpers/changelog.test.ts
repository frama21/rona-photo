import { describe, it, expect } from "bun:test"
import { formatReleaseDate, parseChangelog, parseInline } from "../../../helpers"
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
