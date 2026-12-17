/** What the import dialog says about a finished import, and how added files are merged. */
import { describe, expect, it } from "bun:test"
import { t } from "@/shared/i18n"
import type { ImportSummary } from "@/shared/services/catalog"
import type { ScannedFile } from "@/core/storage/types"
import { dedupeMerge, summaryDescription } from "../../../helpers/import.helpers"

const summary = (over: Partial<ImportSummary> = {}): ImportSummary =>
  ({ imported: 3, skippedDuplicates: 0, rawCataloged: 0, unsupported: 0, errors: [], ...over }) as ImportSummary
const file = (relativePath: string, size: number) => ({ relativePath, file: { size } }) as unknown as ScannedFile

describe("summaryDescription", () => {
  it("is empty when everything was imported", () => {
    expect(summaryDescription(summary(), t)).toBe("")
  })

  it("lists skipped duplicates, RAW files only catalogued, and the other unsupported files", () => {
    const text = summaryDescription(summary({ skippedDuplicates: 2, rawCataloged: 1, unsupported: 4 }), t)
    expect(text).toContain(t("import.import-dialog.duplicates-skipped", { count: 2 }))
    expect(text).toContain(t("import.import-dialog.raw-cataloged", { count: 1 }))
    // 4 unsupported, of which 1 is the RAW already named: the other 3
    expect(text).toContain(t("import.import-dialog.unsupported-files", { count: 3 }))
  })

  it("does not count catalogued RAW files as unsupported again", () => {
    const text = summaryDescription(summary({ rawCataloged: 2, unsupported: 2 }), t)
    expect(text).not.toContain("unsupported file")
  })

  it("ends with how many failed and the first reason", () => {
    const text = summaryDescription(
      summary({ errors: [{ message: "disk full" }, { message: "other" }] as never }),
      t
    )
    expect(text).toBe("2 failed, disk full")
  })
})

describe("dedupeMerge", () => {
  it("adds only the files whose path and size are not listed yet", () => {
    const prev = [file("a.jpg", 1)]
    const merged = dedupeMerge(prev, [file("a.jpg", 1), file("a.jpg", 2), file("b.jpg", 1)])
    expect(merged.map(f => `${f.relativePath}:${f.file.size}`)).toEqual(["a.jpg:1", "a.jpg:2", "b.jpg:1"])
  })
})
