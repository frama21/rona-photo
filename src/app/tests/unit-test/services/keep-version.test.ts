/** A version that is about to lose is kept as a file first, and a missing backup is said out loud, once. */
import { beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { t } from "@/shared/i18n"
import type { ProjectDB } from "@/core/entities/project-db"

interface ToastOptions {
  type?: string
  title: string
}
const toast = vi.fn<(options: ToastOptions) => number>(() => 1)
const writeConflictCopy = vi.fn<(id: string, db: unknown, handle: unknown, at: Date) => Promise<string | null>>()
await mockModule("@/shared/components/ui", async original => ({ ...original, toast }))
await mockModule("@/core/storage/services", async original => ({
  ...original,
  storage: { writeConflictCopy }
}))

import { keepLosingVersion, warnBackupFailed } from "@/shared/services/catalog/services/keep-version.service"

const db = { id: "p1" } as ProjectDB

beforeEach(() => {
  toast.mockClear()
  writeConflictCopy.mockReset()
})

describe("keepLosingVersion", () => {
  it("writes the version beside the database and tells the user where", async () => {
    writeConflictCopy.mockResolvedValue("p1.conflict.json")
    const at = new Date("2026-01-01T00:00:00Z")
    const folder = { name: "shoot" } as unknown as FileSystemDirectoryHandle
    expect(await keepLosingVersion(db, folder, at)).toBe(true)
    expect(writeConflictCopy).toHaveBeenCalledWith("p1", db, folder, at)
    expect(toast).toHaveBeenCalledWith({
      type: "info",
      title: t("project.version-kept-toast", { name: "p1.conflict.json" })
    })
  })

  it("says it could not be kept, so the caller does not drop the version", async () => {
    writeConflictCopy.mockResolvedValue(null)
    expect(await keepLosingVersion(db, null)).toBe(false)
    expect(toast).toHaveBeenCalledWith({ type: "error", title: t("project.version-not-kept-toast") })
  })
})

describe("warnBackupFailed", () => {
  it("warns once per visit", () => {
    warnBackupFailed()
    warnBackupFailed()
    expect(toast).toHaveBeenCalledTimes(1)
    expect(toast).toHaveBeenCalledWith({ type: "warning", title: t("project.backup-failed-toast") })
  })
})
