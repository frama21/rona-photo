/** The Develop viewer area: file name and format head, the canvas, selection bar and shortcut legend. */
import { describe, it, expect, afterEach, beforeEach, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGetter, unstubAllGlobals } from "@/test/globals"
import type { ReactNode } from "react"
import { act, cleanup, render, screen } from "@testing-library/react"

const pipeline = { id: "pipeline" }
const useRenderPipeline = vi.fn((_image: unknown) => pipeline)
await mockModule("@/features/develop/hooks", () => ({ useRenderPipeline }))
await mockModule("@/features/develop/components/viewer", () => ({
  ImageViewer: (p: { image: { id: string }; pipeline: { id: string } }) => (
    <div data-testid="viewer">{`${p.image.id}:${p.pipeline.id}`}</div>
  )
}))
await mockModule("@/features/develop/components/PhotoInfo", () => ({
  DevelopPhotoContextMenu: (p: { image: { id: string }; children: ReactNode }) => (
    <div data-testid={`menu-${p.image.id}`}>{p.children}</div>
  )
}))
await mockModule("@/shared/components/ShortcutLegend", () => ({
  ShortcutLegend: (p: { screen: string }) => <p>legend {p.screen}</p>
}))
await mockModule("@/features/develop/components/DevelopSelectionBar", () => ({
  DevelopSelectionBar: () => <p>selection bar</p>
}))

import { useAppStore } from "@/app/stores"
import { makeImageRecord } from "@/test/factories"
import { resetStore } from "@/test/store-test-utils"
import { useDevelopUiStore, useEditorStore } from "../../../stores"
import { DevelopViewerMain } from "../../../components/DevelopViewerMain"

function open(over: Parameters<typeof makeImageRecord>[1] = {}) {
  resetStore([])
  useAppStore.setState(s => ({ catalog: { ...s.catalog, images: [makeImageRecord("a", over)] } }))
  useEditorStore.setState({ editingImageId: "a" })
}
const main = () => screen.getByRole("main", { name: "Develop" })

beforeEach(() => {
  useDevelopUiStore.getState().resetMobileChrome()
  useDevelopUiStore.getState().setMobileBottomSheet("none")
  useEditorStore.setState({ activeTool: "none" })
  stubGetter(window, "matchMedia", () => () => ({ matches: false }))
  open()
})
afterEach(() => {
  cleanup()
  unstubAllGlobals()
  useEditorStore.setState({ editingImageId: null })
})

describe("DevelopViewerMain", () => {
  it("renders nothing without a photo", () => {
    useEditorStore.setState({ editingImageId: null })
    const { container } = render(<DevelopViewerMain />)
    expect(container.innerHTML).toBe("")
  })

  it("shows the file name and its format beside the viewer fed by the render pipeline", () => {
    render(<DevelopViewerMain />)
    expect(screen.getByTitle("a.jpg").textContent).toBe("a.jpg")
    expect(main().textContent).toContain("JPEG")
    expect(screen.getByTestId("viewer").textContent).toBe("a:pipeline")
    expect(screen.getByTestId("menu-a")).toBeTruthy()
    expect(screen.getByText("selection bar")).toBeTruthy()
    expect(screen.getByText("legend develop")).toBeTruthy()
    expect(useRenderPipeline.mock.calls.at(-1)?.[0]).toMatchObject({ id: "a" })
  })

  it("names a RAW photo RAW and takes the format of another from its mime type", () => {
    open({ isRaw: true, mimeType: "image/x-canon-cr3" })
    const { unmount } = render(<DevelopViewerMain />)
    expect(main().textContent).toContain("RAW")
    unmount()
    open({ mimeType: "image/png" })
    render(<DevelopViewerMain />)
    expect(main().textContent).toContain("PNG")
  })

  it("shows the extension, never octet-stream, when the browser gave no type", () => {
    open({ fileName: "a.jxl", mimeType: "application/octet-stream" })
    render(<DevelopViewerMain />)
    expect(main().textContent).toContain("JXL")
    expect(main().textContent).not.toContain("OCTET")
  })

  it("says that a RAW is shown from the camera's preview", () => {
    const { unmount } = render(<DevelopViewerMain />)
    expect(screen.queryByRole("status")).toBeNull()
    unmount()
    open({ isRaw: true, fromEmbeddedPreview: true })
    render(<DevelopViewerMain />)
    expect(screen.getByRole("status").textContent).toContain("Shown from the camera's preview")
  })

  it("insets the photo while cropping", () => {
    render(<DevelopViewerMain />)
    const frame = () => screen.getByTestId("viewer").parentElement as HTMLElement
    expect(frame().className).not.toContain("p-4")
    act(() => useEditorStore.setState({ activeTool: "crop" }))
    expect(frame().className).toContain("p-4")
  })

  it("lifts the photo above the open mobile sheet, by half the stack height", () => {
    render(<DevelopViewerMain />)
    expect(main().style.transform).toBe("")
    act(() => {
      useDevelopUiStore.getState().setMobileBottomSheet("tools")
      useDevelopUiStore.getState().setMobileChrome({ mobileStackHeight: 400 })
    })
    expect(main().style.transform).toBe("translateY(-200px)")
  })
})
