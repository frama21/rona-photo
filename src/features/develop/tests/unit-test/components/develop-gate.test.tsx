/** Develop shows only with a photo open; otherwise a way back to the Library. */
import { describe, it, expect, afterEach, beforeEach } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { resetStore } from "@/test/store-test-utils"
import { useEditorStore } from "../../../stores"
import { DevelopGate } from "../../../components/DevelopGate"

beforeEach(() => {
  resetStore(["a"])
  useEditorStore.setState({ editingImageId: null })
})
afterEach(cleanup)

describe("DevelopGate", () => {
  it("with no photo open, says so under the Develop landmark and offers Back to Library", () => {
    act(() => useAppStore.getState().ui.setView("develop"))
    render(
      <DevelopGate>
        <p>editor</p>
      </DevelopGate>
    )
    expect(screen.queryByText("editor")).toBeNull()
    expect(screen.getByRole("main", { name: "Develop" })).toBeTruthy()
    expect(screen.getByText("No image selected for editing.")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Back to Library" }))
    expect(useAppStore.getState().ui.view).toBe("library")
  })

  it("renders its children once the photo being edited is in the catalog", () => {
    render(
      <DevelopGate>
        <p>editor</p>
      </DevelopGate>
    )
    expect(screen.queryByText("editor")).toBeNull()
    act(() => useEditorStore.setState({ editingImageId: "a" }))
    expect(screen.getByText("editor")).toBeTruthy()
    expect(screen.queryByText("No image selected for editing.")).toBeNull()
  })
})
