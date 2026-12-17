import { describe, expect, it, vi } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { cleanupExportScratch } from "../../../services/export-scratch.service"
import { EXPORT_OUT_DIR, EXPORT_TMP_DIR } from "../../../constants/export-scratch.constants"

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

describe("cleanupExportScratch on the browser's own OPFS", () => {
  it("cleans the root the browser gives, and does nothing when it is refused", async () => {
    const removed: string[] = []
    const getDirectory = vi.fn(async () => ({ removeEntry: async (n: string) => void removed.push(n) }))
    stubGlobal("navigator", { storage: { getDirectory } })
    expect(await cleanupExportScratch()).toBe(2)
    expect(removed).toEqual([EXPORT_TMP_DIR, EXPORT_OUT_DIR])
    getDirectory.mockRejectedValueOnce(new DOMException("private browsing", "SecurityError"))
    expect(await cleanupExportScratch()).toBe(0)
    expect(removed).toHaveLength(2)
    unstubAllGlobals()
  })

  it("with a resumable batch, counts nothing when there is no leftover at all", async () => {
    const missing = async () => {
      throw new DOMException("x", "NotFoundError")
    }
    const root = { getDirectoryHandle: missing, removeEntry: missing } as unknown as FileSystemDirectoryHandle
    expect(await cleanupExportScratch(root, "job")).toBe(0)
  })
})
