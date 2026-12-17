/** The toast after a batch edit carries an Undo button that restores what the batch changed. */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { dismissToast, getSnapshot } from "@/shared/components/ui/services/toast.service"
import { t } from "@/shared/i18n"
import { toastBatchWithUndo } from "@/shared/services/catalog/helpers"
import { resetStore } from "../../../../test/store-test-utils"

let store: ReturnType<typeof resetStore>
const c = () => store.getState().catalog
const exposure = (id: string) => c().images.find(i => i.id === id)!.editSettings.exposure

beforeEach(() => {
  store = resetStore(["a", "b", "c"])
})
afterEach(() => getSnapshot().forEach(item => dismissToast(item.id)))

describe("toastBatchWithUndo", () => {
  it("offers Undo, and pressing it restores the photos the batch changed and says so", () => {
    c().updateImage("a", { editSettings: { ...c().images[0]!.editSettings, exposure: 1.5 } })
    c().syncSettings("a", ["b", "c"], ["light"])
    expect(exposure("b")).toBe(1.5)
    toastBatchWithUndo("Synced 2 photos", "Light")

    const offer = getSnapshot().find(item => item.title === "Synced 2 photos")!
    expect(offer).toMatchObject({ type: "success", description: "Light" })
    expect(offer.action?.label).toBe(t("common.undo"))
    offer.action!.onClick()

    expect([exposure("b"), exposure("c")]).toEqual([0, 0])
    expect(getSnapshot().some(item => item.title === t("catalog.batch-undo.undone", { count: 2 }))).toBe(true)
  })

  it("does nothing more than say so when there is no batch left to undo", () => {
    toastBatchWithUndo("Done")
    const before = getSnapshot().length
    getSnapshot()
      .find(item => item.title === "Done")!
      .action!.onClick()
    expect(getSnapshot()).toHaveLength(before)
  })
})
