/** Settings > Storage: backend, persistence state and request, project count, writing sidecars. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { stubGetter, unstubAllGlobals } from "@/test/globals"
import { makeImageRecord } from "@/test/factories"
import { resetStore } from "@/test/store-test-utils"
import { useAppStore } from "@/app/stores"
import type { ImageRecord } from "@/core/entities/image-record"

const toast = vi.fn()
await mockModule("@/shared/components/ui", () => ({ toast }))
let backend: "opfs" | "idb" = "opfs"
await mockModule("@/core/storage/services", () => ({ storageBackend: () => backend }))
let recents: () => Promise<unknown[]> = async () => []
const writeSidecar = vi.fn(async (_record: ImageRecord) => true)
await mockModule("@/shared/services/catalog", () => ({ getRecentProjects: () => recents(), writeSidecar }))

const { StorageSection } = await import("../../../components/sections")

/**
 * Renders the section and lets its async checks settle.
 * @returns The render result.
 */
const mount = async () => {
  const view = render(<StorageSection />)
  await act(async () => void (await new Promise(r => setTimeout(r, 0))))
  return view
}

/**
 * Pretends the browser's StorageManager.
 * @param storage - Its `persisted`/`persist`, or undefined for a browser without it.
 */
const withStorage = (
  storage: { persisted?: () => Promise<boolean>; persist?: () => Promise<boolean> } | undefined
) => stubGetter(navigator, "storage", () => storage)

beforeEach(() => {
  resetStore(["a", "b"])
  toast.mockClear()
  writeSidecar.mockClear()
  backend = "opfs"
  recents = async () => []
})
afterEach(() => {
  cleanup()
  unstubAllGlobals()
})

describe("Settings > Storage", () => {
  it("names the backend, the persistence state and how many projects exist", async () => {
    withStorage({ persisted: async () => true })
    recents = async () => [{}, {}, {}]
    await mount()
    expect(screen.getByText("OPFS (Origin Private File System)")).toBeInTheDocument()
    expect(screen.getByText("Allowed")).toBeInTheDocument()
    expect(screen.getByText("3")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Request persistent storage" })).toBeNull()
  })

  it("shows IndexedDB when the browser has no OPFS", async () => {
    backend = "idb"
    withStorage({ persisted: async () => true })
    await mount()
    expect(screen.getByText("IndexedDB")).toBeInTheDocument()
  })

  it("shows placeholders until the checks answer", () => {
    withStorage({ persisted: () => new Promise(() => undefined) })
    recents = () => new Promise(() => undefined)
    render(<StorageSection />)
    expect(screen.getByText("Checking…")).toBeInTheDocument()
    expect(screen.getByText("—")).toBeInTheDocument()
  })

  it("treats a browser without a StorageManager as not allowed, with no request button", async () => {
    withStorage(undefined)
    await mount()
    expect(screen.getByText("Not allowed yet")).toBeInTheDocument()
    expect(screen.getByText(/Without persistent storage/)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Request persistent storage" })).toBeNull()
  })

  it("keeps the placeholders when the checks fail", async () => {
    withStorage({ persisted: async () => Promise.reject(new Error("no")) })
    recents = async () => Promise.reject(new Error("no"))
    await mount()
    expect(screen.getByText("Checking…")).toBeInTheDocument()
    expect(screen.getByText("—")).toBeInTheDocument()
  })

  it("ignores answers that arrive after it unmounted", async () => {
    let answer: (v: boolean) => void = () => undefined
    withStorage({ persisted: () => new Promise<boolean>(r => (answer = r)) })
    let list: (v: unknown[]) => void = () => undefined
    recents = () => new Promise<unknown[]>(r => (list = r))
    const { unmount } = render(<StorageSection />)
    unmount()
    await act(async () => {
      answer(true)
      list([{}])
    })
    expect(document.body.textContent).toBe("")
  })

  it("asks for persistent storage and confirms when granted", async () => {
    const persist = vi.fn(async () => true)
    withStorage({ persisted: async () => false, persist })
    await mount()
    fireEvent.click(screen.getByRole("button", { name: "Request persistent storage" }))
    await act(async () => void (await Promise.resolve()))
    expect(persist).toHaveBeenCalledTimes(1)
    expect(screen.getByText("Allowed")).toBeInTheDocument()
    expect(toast.mock.calls[0]?.[0]).toMatchObject({ type: "success", title: "Persistent storage granted" })
    expect(screen.queryByRole("button", { name: "Request persistent storage" })).toBeNull()
  })

  it("says so when the browser refuses, or the request throws", async () => {
    const persist = vi
      .fn<() => Promise<boolean>>()
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error("x"))
    withStorage({ persisted: async () => false, persist })
    await mount()
    for (let attempt = 0; attempt < 2; attempt++) {
      fireEvent.click(screen.getByRole("button", { name: "Request persistent storage" }))
      await act(async () => void (await Promise.resolve()))
    }
    expect(screen.getByText("Not allowed yet")).toBeInTheDocument()
    expect(toast.mock.calls.map(c => (c[0] as { title: string }).title)).toEqual([
      "The browser did not grant persistent storage.",
      "The browser did not grant persistent storage."
    ])
  })

  describe("write sidecars", () => {
    const sidecarButton = () => screen.getByRole("button", { name: "Write Sidecars (JSON + XMP)" })

    it("is disabled with a hint for a browser-storage project", async () => {
      withStorage({ persisted: async () => true })
      await mount()
      expect(sidecarButton().hasAttribute("disabled")).toBe(true)
      expect(screen.getByText("Folder-bound projects only. Open a folder to write sidecars.")).toBeInTheDocument()
    })

    it("writes a sidecar for each selected photo of a folder project and reports the count", async () => {
      withStorage({ persisted: async () => true })
      useAppStore.setState(s => {
        s.catalog.projectMode = "directory"
        s.catalog.selectedImageIds = ["a", "b"]
      })
      await mount()
      expect(screen.queryByText(/Folder-bound projects only/)).toBeNull()
      fireEvent.click(sidecarButton())
      await act(async () => void (await new Promise(r => setTimeout(r, 0))))
      expect(writeSidecar.mock.calls.map(c => c[0].id)).toEqual(["a", "b"])
      expect(toast.mock.calls[0]?.[0]).toMatchObject({ type: "success", title: "Sidecars written for 2 photos" })
    })

    it("falls back to the active photo, and reports when nothing could be written", async () => {
      withStorage({ persisted: async () => true })
      writeSidecar.mockResolvedValue(false)
      useAppStore.setState(s => {
        s.catalog.projectMode = "directory"
        s.catalog.selectedImageIds = []
        s.catalog.activeImageId = "b"
      })
      await mount()
      fireEvent.click(sidecarButton())
      await act(async () => void (await new Promise(r => setTimeout(r, 0))))
      expect(writeSidecar.mock.calls.map(c => c[0].id)).toEqual(["b"])
      expect(toast.mock.calls[0]?.[0]).toMatchObject({ type: "error", title: "No sidecars written" })
      writeSidecar.mockResolvedValue(true)
    })

    it("says no photo is selected when there is neither selection nor active photo", async () => {
      withStorage({ persisted: async () => true })
      useAppStore.setState(s => {
        s.catalog.projectMode = "directory"
        s.catalog.selectedImageIds = []
        s.catalog.activeImageId = null
        s.catalog.images = [makeImageRecord("z")]
      })
      await mount()
      fireEvent.click(sidecarButton())
      await act(async () => void (await Promise.resolve()))
      expect(writeSidecar).not.toHaveBeenCalled()
      expect(toast.mock.calls[0]?.[0]).toMatchObject({ type: "info", title: "No photos selected" })
    })
  })
})
