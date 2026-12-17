/** The dialog that asks which file a catalog entry is when several files share its fingerprint. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "@/test/store-test-utils"
import type { Ambiguity } from "@/core/project"

const resolveAmbiguity = vi.fn(async (..._args: unknown[]) => "written")
const readCatalog = vi.fn(async (..._args: unknown[]) => ({
  catalog: { files: {} as Record<string, unknown> }
}))
await mockModule("@/shared/services/catalog/services/catalog-reconcile.service", () => ({ resolveAmbiguity }))
await mockModule("@/shared/services/catalog/services/catalog-file.service", () => ({ readCatalog }))

const { CatalogAmbiguityDialog } = await import("@/shared/components/catalog-ambiguity")
const { middle } = await import("@/shared/components/catalog-ambiguity/helpers")
const { MAX_PATH } = await import("@/shared/components/catalog-ambiguity/constants")
const { decideLater, getAmbiguities, setAmbiguities } =
  await import("@/shared/services/catalog/services/catalog-ambiguity.service")

const folder = { name: "folder" } as FileSystemDirectoryHandle
const LONG = "photos/2026/summer/holiday/trip-to-the-coast/IMG_0001.jpg"
const ambiguity = (id: string, path = `${id}.jpg`): Ambiguity => ({
  id,
  path,
  candidates: [
    { path: "a/one.jpg", size: 2048, modified: Date.UTC(2026, 0, 2) },
    { path: LONG, size: 4096, modified: Date.UTC(2026, 0, 3) }
  ]
})

beforeEach(() => {
  resolveAmbiguity.mockClear()
  readCatalog.mockClear()
  resetStore(["x"])
})
afterEach(() => {
  cleanup()
  act(() => decideLater())
})

describe("middle", () => {
  it("keeps short paths and cuts long ones in the middle, within the limit", () => {
    expect(middle("a/b.jpg")).toBe("a/b.jpg")
    const cut = middle(LONG)
    expect(cut).toContain("…")
    expect(cut.length).toBe(MAX_PATH - 13 + 12 + 1)
    expect(cut.startsWith(LONG.slice(0, 12))).toBe(true)
    expect(cut.endsWith("IMG_0001.jpg")).toBe(true)
  })
})

describe("CatalogAmbiguityDialog", () => {
  it("renders nothing while there is nothing to ask", () => {
    render(<CatalogAmbiguityDialog />)
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("asks about the first entry, lists its candidates and counts the waiting questions", () => {
    render(<CatalogAmbiguityDialog />)
    act(() => setAmbiguities(folder, [ambiguity("e1", "gone.jpg"), ambiguity("e2")]))
    expect(screen.getByRole("dialog").textContent).toContain("Which file is gone.jpg?")
    expect(screen.getByRole("dialog").textContent).toContain("2 questions are waiting")
    const rows = screen.getAllByRole("radio")
    expect(rows).toHaveLength(2)
    expect(rows[0].textContent).toContain("a/one.jpg")
    expect(rows[1].textContent).toContain("…")
    expect(rows.map(r => r.getAttribute("aria-checked"))).toEqual(["false", "false"])
    expect(rows.map(r => r.tabIndex)).toEqual([0, -1])
    expect(screen.getByRole("button", { name: "Use this file" }).hasAttribute("disabled")).toBe(true)
  })

  it("only selects on click; Use this file answers with the chosen path and the next question comes up", async () => {
    render(<CatalogAmbiguityDialog />)
    act(() => setAmbiguities(folder, [ambiguity("e1", "gone.jpg"), ambiguity("e2", "next.jpg")]))
    fireEvent.click(screen.getAllByRole("radio")[1])
    expect(screen.getAllByRole("radio").map(r => r.getAttribute("aria-checked"))).toEqual(["false", "true"])
    expect(screen.getAllByRole("radio").map(r => r.tabIndex)).toEqual([-1, 0])
    expect(resolveAmbiguity).not.toHaveBeenCalled()
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Use this file" })))
    expect(resolveAmbiguity).toHaveBeenCalledWith(folder, "e1", LONG)
    expect(screen.getByRole("dialog").textContent).toContain("Which file is next.jpg?")
    // the choice belonged to the earlier entry
    expect(screen.getAllByRole("radio").map(r => r.getAttribute("aria-checked"))).toEqual(["false", "false"])
  })

  it("Enter on the chosen row answers, Enter on another row does not", async () => {
    render(<CatalogAmbiguityDialog />)
    act(() => setAmbiguities(folder, [ambiguity("e1")]))
    const [first, second] = screen.getAllByRole("radio")
    fireEvent.click(second)
    fireEvent.keyDown(first, { key: "Enter" })
    expect(resolveAmbiguity).not.toHaveBeenCalled()
    await act(async () => fireEvent.keyDown(second, { key: "Enter" }))
    expect(resolveAmbiguity).toHaveBeenCalledWith(folder, "e1", LONG)
  })

  it("moves focus between the rows with the arrow keys, wrapping around", () => {
    render(<CatalogAmbiguityDialog />)
    act(() => setAmbiguities(folder, [ambiguity("e1")]))
    const [first, second] = screen.getAllByRole("radio")
    first.focus()
    fireEvent.keyDown(first, { key: "ArrowDown" })
    expect(document.activeElement).toBe(second)
    fireEvent.keyDown(second, { key: "ArrowDown" })
    expect(document.activeElement).toBe(first)
    fireEvent.keyDown(first, { key: "ArrowUp" })
    expect(document.activeElement).toBe(second)
    const other = new KeyboardEvent("keydown", { key: "a", bubbles: true, cancelable: true })
    act(() => void second.dispatchEvent(other))
    expect(other.defaultPrevented).toBe(false)
  })

  it("None of these answers with no path", async () => {
    render(<CatalogAmbiguityDialog />)
    act(() => setAmbiguities(folder, [ambiguity("e1")]))
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "None of these" })))
    expect(resolveAmbiguity).toHaveBeenCalledWith(folder, "e1", null)
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("Decide later drops every question, and so does closing the dialog with Escape", async () => {
    render(<CatalogAmbiguityDialog />)
    act(() => setAmbiguities(folder, [ambiguity("e1"), ambiguity("e2")]))
    fireEvent.click(screen.getByRole("button", { name: "Decide later" }))
    expect(getAmbiguities()).toHaveLength(0)
    expect(screen.queryByRole("dialog")).toBeNull()
    act(() => setAmbiguities(folder, [ambiguity("e3")]))
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" })
    await waitFor(() => expect(getAmbiguities()).toHaveLength(0))
  })

  it("gives the chosen file the entry's rating, label, flag and keywords", async () => {
    resetStore(["x"])
    const { useAppStore } = await import("@/app/stores")
    useAppStore.getState().catalog.updateImage("x", { relativePath: LONG })
    readCatalog.mockResolvedValueOnce({
      catalog: { files: { e1: { rating: 4, colorLabel: "red", flag: "pick", keywords: ["sea"] } } }
    })
    render(<CatalogAmbiguityDialog />)
    act(() => setAmbiguities(folder, [ambiguity("e1")]))
    fireEvent.click(screen.getAllByRole("radio")[1])
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Use this file" })))
    await waitFor(() => expect(useAppStore.getState().catalog.images[0].rating).toBe(4))
    const image = useAppStore.getState().catalog.images[0]
    expect([image.colorLabel, image.flag, image.keywords]).toEqual(["red", "pick", ["sea"]])
  })
})
