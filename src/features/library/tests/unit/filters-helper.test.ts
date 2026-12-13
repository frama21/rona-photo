import { describe, it, expect } from "vitest"
import type { FilterState } from "@/app/stores"
import { hasSidebarFilters } from "../../components/sidebar/helpers/filters.helpers"

const BASE: FilterState = {
  minRating: 0,
  labels: [],
  flags: [],
  search: "",
  fileType: "all",
  collectionId: null,
  smartCollectionId: null,
  hideRejected: false
}

describe("hasSidebarFilters", () => {
  it("is false for the defaults and for search or collection alone", () => {
    expect(hasSidebarFilters(BASE)).toBe(false)
    expect(hasSidebarFilters({ ...BASE, search: "x", collectionId: "c" })).toBe(false)
  })
  it("is true when any sidebar filter is set", () => {
    for (const patch of [
      { minRating: 3 },
      { labels: ["red"] },
      { flags: ["pick"] },
      { fileType: "raw" },
      { hideRejected: true }
    ])
      expect(hasSidebarFilters({ ...BASE, ...patch } as FilterState)).toBe(true)
  })
})
