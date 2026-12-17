import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "bun:test"
import { catalogStatus, mergeCatalog } from "../../../catalog/helpers/catalog.helpers"

/** The contract lives in the design system: the cases are read from there, not copied (E2-2). */
const DIR = resolve(process.cwd(), "design-system/lib/catalog-fixtures")
const read = (file: string) => readFileSync(resolve(DIR, file), "utf8")
const CASES: Array<{ file: string; expect: "valid" | "readonly" | "corrupt" | "merge"; why: string }> = JSON.parse(
  read("cases.json")
)

describe("catalog contract (design-system/lib/catalog-fixtures)", () => {
  it("lists the cases", () => expect(CASES.length).toBeGreaterThan(0))
  for (const c of CASES) {
    it(`${c.file}: ${c.expect}`, () => {
      const text = read(c.file)
      if (c.expect === "merge") {
        const m = JSON.parse(text)
        expect(mergeCatalog(m.base, m.mine, m.disk)).toEqual(m.expected)
      } else {
        expect(catalogStatus(text)).toBe(c.expect)
      }
    })
  }
})
