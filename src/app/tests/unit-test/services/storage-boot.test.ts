/** At app start storage picks its backend and clears the export scratch a dead tab left behind. */
import { describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"

const initStorage = vi.fn<() => Promise<void>>(async () => undefined)
const cleanupExportScratch = vi.fn<(root?: unknown, keep?: string | null) => Promise<void>>(async () => undefined)
await mockModule("@/core/storage/services", () => ({ initStorage, cleanupExportScratch }))

import { bootStorage } from "../../../services/storage-boot.service"

describe("bootStorage", () => {
  it("starts the storage backend and sweeps the scratch folders, keeping nothing when no batch can resume", () => {
    bootStorage(null)
    expect(initStorage).toHaveBeenCalledTimes(1)
    expect(cleanupExportScratch).toHaveBeenLastCalledWith(undefined, null)
  })

  it("keeps the finished outputs of an interrupted export batch that can resume", () => {
    bootStorage("batch-7")
    expect(cleanupExportScratch).toHaveBeenLastCalledWith(undefined, "batch-7")
  })
})
