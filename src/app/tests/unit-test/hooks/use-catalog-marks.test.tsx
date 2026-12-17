/** The Catalog group's controls change the whole selection when the shown photo is part of it, and lock when the catalog is not writable. */
import { beforeEach, describe, expect, it } from "bun:test"
import { act, renderHook } from "@testing-library/react"
import { resetStore } from "@/test/store-test-utils"
import { useAppStore } from "@/app/stores"
import { useCatalogMarks } from "@/shared/services/catalog/hooks/useCatalogMarks"

const catalog = () => useAppStore.getState().catalog
const record = (id: string) => catalog().images.find(i => i.id === id)!
const select = (...ids: string[]) => act(() => useAppStore.setState(s => void (s.catalog.selectedImageIds = ids)))
const marks = (id: string) => renderHook(() => useCatalogMarks(record(id))).result

beforeEach(() => {
  resetStore(["a", "b", "c"])
})

describe("useCatalogMarks", () => {
  it("changes only the shown photo when nothing else is selected", () => {
    const m = marks("a")
    m.current.onRating(4)
    m.current.onLabel("red")
    m.current.onFlag("pick")
    expect(record("a")).toMatchObject({ rating: 4, colorLabel: "red", flag: "pick" })
    expect(record("b")).toMatchObject({ rating: 0, colorLabel: "none", flag: "none" })
  })

  it("changes every selected photo when the shown one is part of a selection", () => {
    select("a", "b")
    const m = marks("a")
    m.current.onRating(3)
    m.current.onLabel("blue")
    m.current.onFlag("reject")
    for (const id of ["a", "b"])
      expect(record(id)).toMatchObject({ rating: 3, colorLabel: "blue", flag: "reject" })
    expect(record("c").rating).toBe(0)
  })

  it("changes only the shown photo when it is not in the selection", () => {
    select("b", "c")
    marks("a").current.onRating(5)
    expect([record("a").rating, record("b").rating, record("c").rating]).toEqual([5, 0, 0])
  })

  it("is unlocked while the shared catalog can be written", () => {
    for (const status of ["none", "valid"] as const) {
      act(() => useAppStore.setState(s => void (s.catalog.catalogStatus = status)))
      expect(marks("a").current.locked).toBe(false)
    }
  })

  it("locks when the shared catalog is read-only or corrupt, and follows a change", () => {
    const { result } = renderHook(() => useCatalogMarks(record("a")))
    for (const status of ["readonly", "corrupt"] as const) {
      act(() => useAppStore.setState(s => void (s.catalog.catalogStatus = status)))
      expect(result.current.locked).toBe(true)
    }
    act(() => useAppStore.setState(s => void (s.catalog.catalogStatus = "valid")))
    expect(result.current.locked).toBe(false)
  })
})
