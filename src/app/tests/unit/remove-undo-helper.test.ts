/** removeWithUndo / Ctrl+Z in Library: the toast has an Undo, and the most recent of removal and batch wins. */
import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { resetStore } from "../../../../tests/store-test-utils"
import { getSnapshot, dismissToast } from "@/shared/components/ui/services/toast.service"
import { removeWithUndo, undoLibraryAction } from "@/shared/services/catalog"

let store: ReturnType<typeof resetStore>
const ids = () => store.getState().catalog.images.map(i => i.id)

beforeEach(() => {
  store = resetStore(["a", "b", "c"])
})
afterEach(() => getSnapshot().forEach(t => dismissToast(t.id)))

describe("removeWithUndo", () => {
  it("removes, toasts with an Undo that lasts, and the Undo brings the photos back", () => {
    removeWithUndo(["a", "b"])
    expect(ids()).toEqual(["c"])
    const toast = getSnapshot().at(-1)!
    expect(toast.title).toBe("Removed 2 photos from the catalog")
    expect(toast.duration).toBeGreaterThanOrEqual(8000)
    toast.action!.onClick()
    expect(ids()).toEqual(["a", "b", "c"])
    expect(getSnapshot().some(t => t.title === "Restored 2 photos")).toBe(true)
  })

  it("Library's Ctrl+Z undoes the removal; with nothing to undo it does nothing", () => {
    expect(undoLibraryAction()).toBe(false)
    removeWithUndo(["c"])
    expect(undoLibraryAction()).toBe(true)
    expect(ids()).toEqual(["a", "b", "c"])
    expect(undoLibraryAction()).toBe(false)
  })

  it("does nothing for no photos", () => {
    removeWithUndo([])
    expect(getSnapshot()).toHaveLength(0)
  })
})
