/** Deleting photos from disk: always asked first, and the result is reported the same way everywhere. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { dismissToast, getSnapshot } from "@/shared/components/ui/services/toast.service"

const confirmDialog = vi.fn<(o: Record<string, unknown>) => Promise<boolean>>(async () => true)
await mockModule("@/shared/components/ui", () => ({ confirmDialog }))
const deleteImagesFromDisk =
  vi.fn<(ids: string[]) => Promise<{ deleted: number; failed: Array<{ reason: string }> }>>()
await mockModule("@/shared/services/catalog/services/delete-images.service", () => ({ deleteImagesFromDisk }))

import { confirmDeleteFromDisk } from "@/shared/services/catalog/helpers/confirm-delete.helpers"

const toasts = () => getSnapshot()
beforeEach(() => {
  confirmDialog.mockReset().mockResolvedValue(true)
  deleteImagesFromDisk.mockReset()
})
afterEach(() => toasts().forEach(t => dismissToast(t.id)))

describe("confirmDeleteFromDisk", () => {
  it("does not even ask when there is nothing to delete", async () => {
    expect(await confirmDeleteFromDisk([], "x")).toBe(0)
    expect(confirmDialog).not.toHaveBeenCalled()
  })

  it("names the photos in a destructive question, and deletes nothing when the user declines", async () => {
    confirmDialog.mockResolvedValueOnce(false)
    expect(await confirmDeleteFromDisk(["a"], "3 rejected photos")).toBe(0)
    expect(confirmDialog).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Permanently delete 3 rejected photos from disk?", destructive: true })
    )
    expect(deleteImagesFromDisk).not.toHaveBeenCalled()
    expect(toasts()).toHaveLength(0)
  })

  it("reports the photos erased, and how many could not be", async () => {
    deleteImagesFromDisk.mockResolvedValueOnce({ deleted: 2, failed: [] })
    expect(await confirmDeleteFromDisk(["a", "b"], "2 photos")).toBe(2)
    expect(deleteImagesFromDisk).toHaveBeenCalledWith(["a", "b"])
    expect(toasts()[0]).toMatchObject({ type: "success", description: undefined })
    deleteImagesFromDisk.mockResolvedValueOnce({ deleted: 1, failed: [{ reason: "locked" }, { reason: "busy" }] })
    expect(await confirmDeleteFromDisk(["a", "b", "c"], "3 photos")).toBe(1)
    expect(toasts().at(-1)?.description).toContain("2")
  })

  it("explains the first reason when nothing could be deleted", async () => {
    deleteImagesFromDisk.mockResolvedValueOnce({ deleted: 0, failed: [{ reason: "read-only folder" }] })
    expect(await confirmDeleteFromDisk(["a"], "a photo")).toBe(0)
    expect(toasts()[0]).toMatchObject({
      type: "error",
      title: "Nothing was deleted",
      description: "read-only folder"
    })
  })

  it("shows nothing when nothing was deleted and nothing failed", async () => {
    deleteImagesFromDisk.mockResolvedValueOnce({ deleted: 0, failed: [] })
    expect(await confirmDeleteFromDisk(["a"], "a photo")).toBe(0)
    expect(toasts()).toHaveLength(0)
  })

  it("reports a deletion that throws", async () => {
    deleteImagesFromDisk.mockRejectedValueOnce(new Error("no access"))
    expect(await confirmDeleteFromDisk(["a"], "a photo")).toBe(0)
    expect(toasts()[0]).toMatchObject({ type: "error", title: "Delete failed", description: "no access" })
  })
})
