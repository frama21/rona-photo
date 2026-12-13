import { describe, expect, it } from "vitest"
import { cleanupExportScratch } from "@/core/storage/services/export-scratch.service"
import { EXPORT_OUT_DIR, EXPORT_TMP_DIR } from "@/core/storage/constants/export-scratch.constants"

describe("cleanupExportScratch", () => {
  it("removes leftover export folders recursively and ignores missing ones", async () => {
    const present = new Set([EXPORT_TMP_DIR])
    const calls: Array<[string, unknown]> = []
    const root = {
      removeEntry: async (name: string, opts: unknown) => {
        calls.push([name, opts])
        if (!present.has(name)) throw new DOMException("missing", "NotFoundError")
      }
    } as unknown as FileSystemDirectoryHandle
    expect(await cleanupExportScratch(root)).toBe(1)
    expect(calls).toEqual([
      [EXPORT_TMP_DIR, { recursive: true }],
      [EXPORT_OUT_DIR, { recursive: true }]
    ])
  })

  it("is a no-op without OPFS", async () => {
    expect(await cleanupExportScratch()).toBe(0)
  })
})
