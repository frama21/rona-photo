/** Develop's top-bar actions: undo, redo, before / after and the phone info button. */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { resetStore } from "../../../../../test/store-test-utils"
import { useDevelopUiStore, useEditorStore } from "../../../stores"
import { DevelopNavbarActions } from "../../../components/navbar-actions/components/DevelopNavbarActions"
import { UndoRedoButtons } from "../../../components/navbar-actions/components/UndoRedoButtons"

const ed = () => useEditorStore.getState()
const photo = () => useAppStore.getState().catalog.images.find(i => i.id === "a")!

beforeEach(() => {
  resetStore(["a"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  useDevelopUiStore.setState(useDevelopUiStore.getInitialState(), true)
})
afterEach(cleanup)

describe("UndoRedoButtons", () => {
  it("disables both buttons while the photo has no history", () => {
    ed().openInEditor("a")
    render(<UndoRedoButtons />)
    expect(screen.getByRole("button", { name: "Undo" }).hasAttribute("disabled")).toBe(true)
    expect(screen.getByRole("button", { name: "Redo" }).hasAttribute("disabled")).toBe(true)
  })

  it("undoes and redoes the open photo's edit through the buttons", () => {
    ed().openInEditor("a")
    ed().setAdjustment("exposure", 1)
    ed().commitHistory("Exposure")
    render(<UndoRedoButtons />)
    const undo = screen.getByRole("button", { name: "Undo" })
    const redo = screen.getByRole("button", { name: "Redo" })
    expect(undo.hasAttribute("disabled")).toBe(false)
    expect(redo.hasAttribute("disabled")).toBe(true)
    fireEvent.click(undo)
    expect(ed().editSettings.exposure).toBe(0)
    expect(photo().historyIndex).toBe(-1)
    expect(undo.hasAttribute("disabled")).toBe(true)
    expect(redo.hasAttribute("disabled")).toBe(false)
    fireEvent.click(redo)
    expect(ed().editSettings.exposure).toBe(1)
  })
})

describe("DevelopNavbarActions", () => {
  it("toggles before / after in the editor", () => {
    render(<DevelopNavbarActions />)
    const toggle = screen.getByRole("button", { name: "Before / After" })
    expect(toggle.getAttribute("aria-pressed")).toBe("false")
    fireEvent.click(toggle)
    expect(ed().beforeAfter).toBe(true)
    expect(screen.getByRole("button", { name: "Before / After" }).getAttribute("aria-pressed")).toBe("true")
    fireEvent.click(screen.getByRole("button", { name: "Before / After" }))
    expect(ed().beforeAfter).toBe(false)
  })

  it("opens the phone photo info with the Info button", () => {
    render(<DevelopNavbarActions />)
    expect(useDevelopUiStore.getState().mobilePhotoInfoOpen).toBe(false)
    fireEvent.click(screen.getByRole("button", { name: "Info" }))
    expect(useDevelopUiStore.getState().mobilePhotoInfoOpen).toBe(true)
  })
})
