/** The toolbar search box: typing filters the catalog after a short pause; a filter reset empties the box. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { resetStore } from "@/test/store-test-utils"
import { useAppStore } from "@/app/stores"
import { advanceTimers } from "@/test/wait"
import { SearchField } from "../../../components/grid/SearchField"

const search = () => useAppStore.getState().catalog.filter.search
const box = () => screen.getByRole("searchbox", { name: "Search photos" }) as HTMLInputElement

beforeEach(() => {
  vi.useFakeTimers()
  resetStore(["a"])
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe("SearchField", () => {
  it("starts with the text already in the filter", () => {
    act(() => useAppStore.getState().catalog.setFilter({ search: "dune" }))
    render(<SearchField />)
    expect(box().value).toBe("dune")
  })

  it("shows what is typed at once but filters only after 300 ms of quiet", async () => {
    render(<SearchField />)
    fireEvent.change(box(), { target: { value: "sun" } })
    await act(() => advanceTimers(200))
    fireEvent.change(box(), { target: { value: "sunset" } })
    expect(box().value).toBe("sunset")
    await act(() => advanceTimers(200))
    expect(search()).toBe("") // the pause restarted with the second keystroke
    await act(() => advanceTimers(150))
    expect(search()).toBe("sunset")
  })

  it("empties the box when the filters are reset elsewhere", () => {
    render(<SearchField />)
    fireEvent.change(box(), { target: { value: "fog" } })
    act(() => useAppStore.getState().catalog.setFilter({ search: "fog" }))
    expect(box().value).toBe("fog")
    act(() => useAppStore.getState().catalog.resetFilter())
    expect(box().value).toBe("")
  })

  it("drops a pending search when it is removed", async () => {
    const { unmount } = render(<SearchField />)
    fireEvent.change(box(), { target: { value: "late" } })
    unmount()
    await act(() => advanceTimers(500))
    expect(search()).toBe("")
  })
})
