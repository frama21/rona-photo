import { describe, it, expect, beforeEach } from "vitest"
import { useAppStore } from "@/app/stores"
import { resetAnnouncer } from "@/shared/components/a11y/services/announcer.service"
import { moveCollection, movePhotoInCollection } from "../../helpers/move-actions.helpers"

const names = () => useAppStore.getState().catalog.collections.map(c => c.name)

beforeEach(() => {
  resetAnnouncer()
  useAppStore.setState(useAppStore.getInitialState(), true)
})

describe("reorder without dragging (SRS-CTL-014, TC-069)", () => {
  it("moves collections up, down, to the top and to the bottom", () => {
    const { catalog } = useAppStore.getState()
    for (const n of ["A", "B", "C", "D"]) catalog.createCollection(n)
    const id = (n: string) => useAppStore.getState().catalog.collections.find(c => c.name === n)!.id
    moveCollection("collection", id("C"), "up")
    expect(names()).toEqual(["A", "C", "B", "D"])
    moveCollection("collection", id("A"), "bottom")
    expect(names()).toEqual(["C", "B", "D", "A"])
    moveCollection("collection", id("D"), "top")
    expect(names()).toEqual(["D", "C", "B", "A"])
    moveCollection("collection", id("D"), "up") // already first: nothing happens
    expect(names()).toEqual(["D", "C", "B", "A"])
  })

  it("moves smart collections the same way", () => {
    const { catalog } = useAppStore.getState()
    const mk = (id: string) => ({ id, name: id, rules: [], match: "all" as const, createdAt: "" })
    for (const id of ["s1", "s2", "s3"]) catalog.createSmartCollection(mk(id) as never)
    moveCollection("smart", "s3", "top")
    expect(useAppStore.getState().catalog.smartCollections.map(s => s.id)).toEqual(["s3", "s1", "s2"])
  })

  it("moves a photo inside a collection", () => {
    const { catalog } = useAppStore.getState()
    catalog.createCollection("Trip")
    const cid = useAppStore.getState().catalog.collections[0].id
    useAppStore.setState(s => ({
      catalog: {
        ...s.catalog,
        collections: s.catalog.collections.map(c => ({ ...c, imageIds: ["p1", "p2", "p3"] }))
      }
    }))
    movePhotoInCollection(cid, "p3", "top")
    expect(useAppStore.getState().catalog.collections[0].imageIds).toEqual(["p3", "p1", "p2"])
    movePhotoInCollection(cid, "p1", "down")
    expect(useAppStore.getState().catalog.collections[0].imageIds).toEqual(["p3", "p2", "p1"])
  })
})
