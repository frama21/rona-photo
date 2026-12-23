/** The notes and layers shown while a photo opens: failure card, status line and the thumbnail placeholder. */
import { describe, it, expect, vi, beforeEach, afterEach } from "bun:test"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"

const resolvers = new Map<string, (url: string | null) => void>()
await mockModule("@/core/storage/services/storage.service", () => ({
  storage: {
    assetUrl: (_p: string, _k: string, name: string) => new Promise(res => resolvers.set(name, res)),
    watchAsset: () => () => undefined
  }
}))
await mockModule("@/shared/services/processing", () => ({
  requestThumbnail: vi.fn(),
  releaseThumbnail: vi.fn(),
  isThumbnailCurrent: () => true
}))

import { useAppStore } from "@/app/stores"
import { makeImageRecord } from "@/test/factories"
import { OpenFailed } from "../../../components/viewer/components/OpenFailed"
import { OpenStatus } from "../../../components/viewer/components/OpenStatus"
import { OpenPlaceholder } from "../../../components/viewer/components/OpenPlaceholder"

afterEach(() => {
  cleanup()
  delete document.documentElement.dataset.vtDir
})

describe("OpenFailed", () => {
  it("says the photo could not be opened and retries on the button", () => {
    const onRetry = vi.fn()
    render(<OpenFailed onRetry={onRetry} />)
    expect(screen.getByRole("alert").textContent).toContain("This photo could not be opened.")
    fireEvent.click(screen.getByRole("button", { name: "Retry" }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it("says the original is gone from the folder when it is missing", () => {
    render(<OpenFailed onRetry={() => {}} missing />)
    expect(screen.getByRole("alert").textContent).toContain("Original file not found")
    expect(screen.getByRole("alert").textContent).not.toContain("could not be opened")
  })
})

describe("OpenStatus", () => {
  it("shows nothing once the photo is editable and settled", () => {
    const { container } = render(<OpenStatus loading={false} refining={false} preview={false} />)
    expect(container.firstChild).toBeNull()
  })

  it("says Loading while the source decodes, with a spinner", () => {
    render(<OpenStatus loading refining={false} preview={false} />)
    expect(screen.getByRole("status").textContent).toContain("Loading image…")
    expect(screen.getByRole("status").querySelector("span[aria-hidden=true]")).not.toBeNull()
  })

  it("says Refining while the 8-bit rendering finishes", () => {
    render(<OpenStatus loading={false} refining preview={false} />)
    expect(screen.getByRole("status").textContent).toContain("Refining…")
  })

  it("says it is a RAW preview until the RAW pixels are in", () => {
    render(<OpenStatus loading={false} refining={false} preview />)
    expect(screen.getByRole("status").textContent).toContain("Preview — loading the RAW…")
  })

  it("loading wins over the RAW preview note", () => {
    render(<OpenStatus loading refining={false} preview />)
    expect(screen.getByRole("status").textContent).toContain("Loading image…")
  })

  it("says Preview detail, without a spinner, when only the zoomed view is low resolution", () => {
    render(<OpenStatus loading={false} refining={false} preview={false} previewDetail />)
    expect(screen.getByRole("status").textContent).toBe("Preview detail")
    expect(screen.getByRole("status").querySelector("span[aria-hidden=true]")).toBeNull()
  })
})

describe("OpenPlaceholder", () => {
  const image = makeImageRecord("a")
  beforeEach(() => {
    resolvers.clear()
    useAppStore.setState(useAppStore.getInitialState(), true)
    useAppStore.getState().catalog.setProject({
      id: "p",
      name: "P",
      mode: "opfs",
      settings: { mode: "opfs", previewResolution: 1920, writeSidecars: false },
      createdAt: "",
      images: [image],
      collections: [],
      smartCollections: [],
      presets: [],
      exportPresets: []
    } as never)
  })

  it("renders an empty hidden layer until the thumbnail is resolved", () => {
    const { container } = render(<OpenPlaceholder image={image} loading />)
    expect(container.querySelector("img")).toBeNull()
    expect((container.firstChild as HTMLElement).className).toContain("opacity-0")
  })

  it("shows the thumbnail while loading and fades out once the source is ready", async () => {
    const { container, rerender } = render(<OpenPlaceholder image={image} loading />)
    await waitFor(() => expect(resolvers.size).toBeGreaterThan(0))
    resolvers.forEach(r => r("blob:thumb"))
    await waitFor(() => expect(container.querySelector("img")?.getAttribute("src")).toBe("blob:thumb"))
    const layer = container.firstChild as HTMLElement
    expect(layer.className).toContain("opacity-100")
    expect(layer.getAttribute("aria-hidden")).toBe("true")
    expect((container.querySelector("img") as HTMLElement).style.viewTransitionName).toBeFalsy()
    rerender(<OpenPlaceholder image={image} loading={false} />)
    expect(layer.className).toContain("opacity-0")
  })

  it("takes part in the forward view transition by naming the picture", async () => {
    document.documentElement.dataset.vtDir = "forward"
    const { container } = render(<OpenPlaceholder image={image} loading />)
    await waitFor(() => expect(resolvers.size).toBeGreaterThan(0))
    resolvers.forEach(r => r("blob:thumb"))
    await waitFor(() => expect(container.querySelector("img")).not.toBeNull())
    expect(container.querySelector("img")?.getAttribute("style")).toContain("photo")
  })
})
