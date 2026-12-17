/** Dev-only tools in Settings > Performance: seed and remove synthetic DEMO_ photos. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { makeImageRecord } from "@/test/factories"
import { resetStore } from "@/test/store-test-utils"
import { useAppStore } from "@/app/stores"

const toast = vi.fn()
await mockModule("@/shared/components/ui", () => ({ toast }))
const seedDemoCatalog = vi.fn(async (_count: number, _onProgress: (done: number) => void) => undefined)
await mockModule("@/shared/services/catalog/dev", () => ({ seedDemoCatalog }))

const { DeveloperSubsection } = await import("../../../components/sections/DeveloperSubsection")

const seedButton = () => screen.getByRole("button", { name: /Seed demo catalog|Seeding…/ })
const countField = () =>
  screen.getByRole<HTMLInputElement>("spinbutton", { name: "Number of demo photos to seed" })
const lastToast = () => toast.mock.calls.at(-1)?.[0]

beforeEach(() => {
  resetStore(["a"])
  toast.mockClear()
  seedDemoCatalog.mockReset()
  seedDemoCatalog.mockResolvedValue(undefined)
})
afterEach(cleanup)

describe("DeveloperSubsection", () => {
  it("is disabled, with a hint, while no project is open", () => {
    useAppStore.getState().catalog.closeProject()
    render(<DeveloperSubsection />)
    expect(seedButton().hasAttribute("disabled")).toBe(true)
    expect(screen.getByRole("button", { name: "Remove demo photos" }).hasAttribute("disabled")).toBe(true)
    expect(screen.getByText("Open a project to seed demo photos.")).toBeInTheDocument()
  })

  it("seeds the typed count, reports progress as a percentage, completes the operation and confirms", async () => {
    seedDemoCatalog.mockImplementation(async (_count, onProgress) => {
      onProgress(250)
      const [op] = useAppStore.getState().status.operations
      expect(op?.state).toBe("running")
      expect(op?.progress).toBe(25)
    })
    render(<DeveloperSubsection />)
    expect(countField().value).toBe("10000")
    fireEvent.change(countField(), { target: { value: "1000" } })
    fireEvent.click(seedButton())
    await act(async () => void (await new Promise(r => setTimeout(r, 0))))
    expect(seedDemoCatalog.mock.calls[0]?.[0]).toBe(1000)
    const [op] = useAppStore.getState().status.operations
    expect(op?.state).toBe("done")
    expect(op?.label).toBe("Seeding 1,000 demo photos…")
    expect(lastToast()).toMatchObject({ type: "success", title: "Seeded 1,000 demo photos" })
    expect(seedButton().textContent).toBe("Seed demo catalog") // unlocked again
  })

  it("locks the buttons while seeding", async () => {
    let finish: () => void = () => undefined
    seedDemoCatalog.mockImplementation(() => new Promise<undefined>(r => (finish = () => r(undefined))))
    render(<DeveloperSubsection />)
    fireEvent.click(seedButton())
    await act(async () => void (await new Promise(r => setTimeout(r, 0))))
    expect(seedButton().textContent).toBe("Seeding…")
    expect(seedButton().hasAttribute("disabled")).toBe(true)
    expect(screen.getByRole("button", { name: "Remove demo photos" }).hasAttribute("disabled")).toBe(true)
    await act(async () => finish())
    expect(seedButton().textContent).toBe("Seed demo catalog")
  })

  it.each(["0", "-5", "", "abc"])("rejects the count %p without seeding", value => {
    render(<DeveloperSubsection />)
    fireEvent.change(countField(), { target: { value } })
    fireEvent.click(seedButton())
    expect(seedDemoCatalog).not.toHaveBeenCalled()
    expect(lastToast()).toMatchObject({ type: "warning", title: "Enter a photo count of at least 1" })
    expect(useAppStore.getState().status.operations).toHaveLength(0)
  })

  it("fails the operation and shows the reason when seeding throws", async () => {
    seedDemoCatalog.mockRejectedValue(new Error("disk full"))
    render(<DeveloperSubsection />)
    fireEvent.change(countField(), { target: { value: "5" } })
    fireEvent.click(seedButton())
    await act(async () => void (await new Promise(r => setTimeout(r, 0))))
    const [op] = useAppStore.getState().status.operations
    expect(op?.state).toBe("error")
    expect(op?.error).toBe("disk full")
    expect(lastToast()).toMatchObject({ type: "error", title: "Demo seeding failed", description: "disk full" })
  })

  it("reports a non-Error failure as text", async () => {
    seedDemoCatalog.mockRejectedValue("nope")
    render(<DeveloperSubsection />)
    fireEvent.change(countField(), { target: { value: "5" } })
    fireEvent.click(seedButton())
    await act(async () => void (await new Promise(r => setTimeout(r, 0))))
    expect(lastToast()).toMatchObject({ type: "error", description: "nope" })
  })

  it("removes only the DEMO_ photos", () => {
    useAppStore.setState(s => {
      s.catalog.images = [
        makeImageRecord("a"),
        makeImageRecord("d1", { fileName: "DEMO_0001.jpg" }),
        makeImageRecord("d2", { fileName: "DEMO_0002.jpg" })
      ]
    })
    render(<DeveloperSubsection />)
    fireEvent.click(screen.getByRole("button", { name: "Remove demo photos" }))
    expect(useAppStore.getState().catalog.images.map(i => i.id)).toEqual(["a"])
    expect(lastToast()).toMatchObject({ type: "success", title: "Removed 2 demo photos" })
  })

  it("says so when there are no demo photos to remove", () => {
    render(<DeveloperSubsection />)
    fireEvent.click(screen.getByRole("button", { name: "Remove demo photos" }))
    expect(useAppStore.getState().catalog.images).toHaveLength(1)
    expect(lastToast()).toMatchObject({ type: "info", title: "No demo photos found" })
  })
})
