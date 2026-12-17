import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "bun:test"
import { PROJECT_DB_FILES } from "../../../project-db-view/constants/project-db-view.constants"
import { readProjectDb } from "../../../project-db-view/helpers/project-db-view.helpers"
import type { DbApp, ProjectDbView } from "../../../project-db-view/types"

/** The contract lives in the design system: the cases are read from there, not copied (E3-1). */
const DIR = join(process.cwd(), "design-system/lib/project-db-fixtures")
const CASES: Array<{ file: string; app: DbApp; expect: string; view?: ProjectDbView; why: string }> = JSON.parse(
  readFileSync(join(DIR, "cases.json"), "utf8")
)

describe("project DB reader (design-system/lib/project-db-fixtures)", () => {
  it("lists the cases", () => expect(CASES.length).toBeGreaterThan(0))
  for (const c of CASES) {
    it(`${c.file}: ${c.expect}`, () => {
      const r = readProjectDb(c.app, readFileSync(join(DIR, c.file), "utf8"))
      expect<string>(r.status).toBe(c.expect)
      if (c.view) expect(r.view).toEqual(c.view)
      else expect(r.view).toBeUndefined()
    })
  }
  it("knows the file names, the first one preferred", () => {
    expect(PROJECT_DB_FILES.rona).toEqual([".rona-db.json"])
    expect(PROJECT_DB_FILES.nata[0]).toBe(".nata-sort-db.json")
  })
  it("never throws on anything", () => {
    for (const t of ["", "null", "[]", "1", '{"__proto__":{}}'])
      expect(readProjectDb("kala", t).status).toBe("corrupt")
  })
})
