import { afterEach, describe, expect, it, vi } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { ExportQueueSheet } from "@/shared/components/export-queue"
import {
  addFailedExport,
  addReadyExport,
  beginExportQueue,
  dismissExportQueue,
  finishExportQueue,
  setExportRetry,
  updateExportQueue
} from "@/shared/components/export-queue"

let restoreUrl = () => {}
afterEach(() => {
  restoreUrl()
  restoreUrl = () => {}
  act(() => dismissExportQueue())
  cleanup()
  unstubAllGlobals()
})

/**
 * A finished export file.
 * @param name - File name.
 * @returns The file.
 */
const file = (name: string) => new File([new Uint8Array(4)], name, { type: "image/jpeg" })

describe("ExportQueueSheet", () => {
  it("is hidden until a batch starts, then shows progress and a cancel button", () => {
    const cancel = vi.fn()
    render(<ExportQueueSheet />)
    expect(screen.queryByRole("region")).toBeNull()
    act(() => {
      beginExportQueue(3, "Exporting 1 of 3…", cancel)
      updateExportQueue(2, 40, "Exporting 2 of 3 — about 20s left")
    })
    expect(screen.getByRole("region", { name: "Exporting" })).toBeInTheDocument()
    expect(screen.getByRole("progressbar", { name: /Exporting 2 of 3/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    expect(cancel).toHaveBeenCalledTimes(1)
  })

  it("shares finished photos one by one with Share next, then marks them saved", async () => {
    const share = vi.fn(async () => undefined)
    stubGlobal("navigator", { ...navigator, canShare: () => true, share })
    render(<ExportQueueSheet />)
    act(() => {
      beginExportQueue(2, "Exporting", () => undefined)
      addReadyExport("job", file("a.jpg"))
      addReadyExport("job", file("b.jpg"))
    })
    const next = screen.getByRole("button", { name: "Share next (2 left)" })
    fireEvent.click(next)
    await waitFor(() => expect(screen.getByRole("button", { name: "Share next (1 left)" })).toBeInTheDocument())
    expect(share).toHaveBeenCalledWith({ files: [expect.objectContaining({ name: "a.jpg" })] })
    expect(screen.getByText("Saved")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Share b.jpg" }))
    // Compare the text, not the element: a failed `toBeNull()` makes bun print the whole DOM node with its React fibers (about 3 s).
    await waitFor(() => expect(screen.queryByRole("button", { name: /Share next/ })?.textContent).toBeUndefined())
    expect(screen.getAllByText("Saved")).toHaveLength(2)
  })

  it("treats a cancelled share sheet as no error and keeps the file pending", async () => {
    const abort = Object.assign(new Error("cancelled"), { name: "AbortError" })
    stubGlobal("navigator", { ...navigator, canShare: () => true, share: vi.fn().mockRejectedValue(abort) })
    render(<ExportQueueSheet />)
    act(() => {
      beginExportQueue(1, "Exporting", () => undefined)
      addReadyExport("job", file("a.jpg"))
    })
    fireEvent.click(screen.getByRole("button", { name: "Share next (1 left)" }))
    await waitFor(() => expect(screen.getByRole("button", { name: "Share next (1 left)" })).toBeInTheDocument())
    expect(screen.queryByText("Saved")).toBeNull()
  })

  it("lists failures with their reason and can be dismissed when done", () => {
    render(<ExportQueueSheet />)
    act(() => {
      beginExportQueue(2, "Exporting", () => undefined)
      addFailedExport("broken.dng", "The original could not be decoded", "img-1")
      finishExportQueue()
    })
    const list = screen.getByRole("list", { name: "Exported photos" })
    expect(list).toHaveTextContent("broken.dng")
    expect(list).toHaveTextContent("The original could not be decoded")
    fireEvent.click(screen.getByRole("button", { name: "Close and delete unsaved exports" }))
    expect(screen.queryByRole("region")).toBeNull()
  })

  it("offers Retry failed once the batch is done, and the button runs what the export module registered", () => {
    const retry = vi.fn()
    render(<ExportQueueSheet />)
    act(() => {
      beginExportQueue(2, "Exporting", () => undefined)
      addFailedExport("broken.dng", "The original could not be decoded", "img-1")
      finishExportQueue()
    })
    expect(screen.queryByRole("button", { name: "Retry failed" })).toBeNull()
    act(() => setExportRetry(retry))
    act(() => screen.getByRole("button", { name: "Retry failed" }).click())
    expect(retry).toHaveBeenCalledTimes(1)
  })

  it("warns when the browser's storage is nearly full once the batch is done", async () => {
    const MB = 1048576
    stubGlobal("navigator", {
      ...navigator,
      storage: { estimate: async () => ({ usage: 900 * MB, quota: 1000 * MB }) }
    })
    render(<ExportQueueSheet />)
    act(() => {
      beginExportQueue(1, "Exporting", () => undefined)
      addReadyExport("job", file("a.jpg"))
      finishExportQueue()
    })
    await waitFor(() => expect(document.body.textContent).toContain("900 MB"))
  })

  it("says nothing about storage when the estimate has no quota", async () => {
    stubGlobal("navigator", { ...navigator, storage: { estimate: async () => ({ usage: 5 }) } })
    render(<ExportQueueSheet />)
    act(() => {
      beginExportQueue(1, "Exporting", () => undefined)
      addReadyExport("job", file("a.jpg"))
      finishExportQueue()
    })
    await act(async () => {})
    expect(document.body.textContent).not.toContain("MB")
  })

  it("deletes the shared file from the browser's storage after it was delivered", async () => {
    const removeEntry = vi.fn(async () => undefined)
    const jobDir = { removeEntry }
    const outDir = { getDirectoryHandle: vi.fn(async () => jobDir) }
    const getDirectory = vi.fn(async () => ({ getDirectoryHandle: vi.fn(async () => outDir) }))
    stubGlobal("navigator", {
      ...navigator,
      canShare: () => true,
      share: vi.fn(async () => undefined),
      storage: { getDirectory }
    })
    render(<ExportQueueSheet />)
    act(() => {
      beginExportQueue(1, "Exporting", () => undefined)
      addReadyExport("job", file("a.jpg"))
    })
    fireEvent.click(screen.getByRole("button", { name: "Share next (1 left)" }))
    await waitFor(() => expect(removeEntry).toHaveBeenCalledWith("a.jpg"))
    expect(outDir.getDirectoryHandle).toHaveBeenCalledWith("job")
  })

  it("downloads the file when the share sheet refuses it", async () => {
    const refused = Object.assign(new Error("denied"), { name: "NotAllowedError" })
    stubGlobal("navigator", { ...navigator, canShare: () => true, share: vi.fn().mockRejectedValue(refused) })
    const createObjectURL = vi.fn(() => "blob:a")
    const realCreate = URL.createObjectURL
    URL.createObjectURL = createObjectURL
    restoreUrl = () => (URL.createObjectURL = realCreate)
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined)
    render(<ExportQueueSheet />)
    act(() => {
      beginExportQueue(1, "Exporting", () => undefined)
      addReadyExport("job", file("a.jpg"))
    })
    fireEvent.click(screen.getByRole("button", { name: "Share next (1 left)" }))
    await waitFor(() => expect(screen.getByText("Saved")).toBeInTheDocument())
    expect(createObjectURL).toHaveBeenCalledTimes(1)
    expect(click).toHaveBeenCalledTimes(1)
    click.mockRestore()
  })

  it("downloads the file when this browser cannot share files", async () => {
    stubGlobal("navigator", { ...navigator, canShare: undefined })
    const createObjectURL = vi.fn(() => "blob:b")
    const realCreate = URL.createObjectURL
    URL.createObjectURL = createObjectURL
    restoreUrl = () => (URL.createObjectURL = realCreate)
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined)
    render(<ExportQueueSheet />)
    act(() => {
      beginExportQueue(1, "Exporting", () => undefined)
      addReadyExport("job", file("b.jpg"))
    })
    fireEvent.click(screen.getByRole("button", { name: "Share b.jpg" }))
    await waitFor(() => expect(screen.getByText("Saved")).toBeInTheDocument())
    expect(createObjectURL).toHaveBeenCalledTimes(1)
    click.mockRestore()
  })
})
