/** "Remove from catalog" can be undone: same ids, same positions, same collection places; delete-from-disk cannot. */
import { describe, it, expect, beforeEach } from "bun:test"
import { resetStore } from "../../../../test/store-test-utils"
import { makeImageRecord } from "../../../../test/factories"

let store: ReturnType<typeof resetStore>
const c = () => store.getState().catalog
const ids = () => c().images.map(i => i.id)

beforeEach(() => {
  store = resetStore(["a", "b", "c", "d", "e"])
})

describe("removeImages undoable + restoreRemoved", () => {
  it("brings back the photos at their old positions, with edits, collection places and thumbnail generations", () => {
    const col = c().createCollection("Keepers")
    c().addToCollection(["a", "b", "c", "d"], col)
    c().setThumbSig("b", "sig-b")
    c().setRating(["b"], 4)

    c().removeImages(["b", "d"], { undoable: true })
    expect(ids()).toEqual(["a", "c", "e"])
    expect(c().collections[0].imageIds).toEqual(["a", "c"])
    expect(c().thumbSigs.b).toBeUndefined()

    expect(c().restoreRemoved()).toBe(2)
    expect(ids()).toEqual(["a", "b", "c", "d", "e"])
    expect(c().collections[0].imageIds).toEqual(["a", "b", "c", "d"])
    expect(c().thumbSigs.b).toBe("sig-b")
    expect(c().images.find(i => i.id === "b")?.rating).toBe(4)
    expect(c().lastRemoval).toBeNull()
    expect(c().restoreRemoved()).toBe(0) // one level
  })

  it("is not kept for a plain removal (delete from disk uses it), so there is nothing to restore", () => {
    c().removeImages(["a"])
    expect(c().lastRemoval).toBeNull()
    expect(c().restoreRemoved()).toBe(0)
    expect(ids()).toEqual(["b", "c", "d", "e"])
  })

  it("skips a photo that was re-imported meanwhile (same file path) and a collection deleted meanwhile", () => {
    const col = c().createCollection("Gone")
    c().addToCollection(["a"], col)
    c().removeImages(["a", "b"], { undoable: true })
    c().addImages([makeImageRecord("a2", { relativePath: "a.jpg" })], "p1")
    c().deleteCollection(col)

    expect(c().restoreRemoved()).toBe(1) // only b; a.jpg is back as a2
    // b goes back to its old index (1) among what is there now: [c, d, e, a2] → [c, b, d, e, a2]
    expect(ids()).toEqual(["c", "b", "d", "e", "a2"])
    expect(c().images.some(i => i.id === "a")).toBe(false)
  })

  it("a newer batch edit or a closed project drops the undo (one level, current project only)", () => {
    c().removeImages(["a"], { undoable: true })
    c().closeProject()
    expect(c().lastRemoval).toBeNull()
    expect(c().restoreRemoved()).toBe(0)

    store = resetStore(["a", "b"])
    c().removeImages(["a"], { undoable: true })
    expect(c().lastBatch).toBeNull()
  })
})
