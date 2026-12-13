import { describe, it, expect, beforeEach } from "vitest"
import { useAppStore } from "@/app/stores"
import { useImportStore } from "../../stores/import.store"
import { setImportOpen } from "../../helpers/close-import.helpers"

const file = (name: string, size = 1) => ({ file: new File(["x".repeat(size)], name), relativePath: name })

beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState(), true)
  useImportStore.setState(useImportStore.getInitialState(), true)
})

describe("import store", () => {
  it("stages files once: the same path and size is skipped", () => {
    useImportStore.getState().addFiles([file("a.jpg"), file("b.jpg")])
    useImportStore.getState().addFiles([file("a.jpg"), file("a.jpg", 2)])
    expect(useImportStore.getState().files.map(f => `${f.relativePath}:${f.file.size}`)).toEqual([
      "a.jpg:1",
      "b.jpg:1",
      "a.jpg:2"
    ])
  })

  it("closing the dialog clears the staged files and the drag highlight but keeps the options", () => {
    useAppStore.getState().ui.setImportDialogOpen(true)
    const s = useImportStore.getState()
    s.addFiles([file("a.jpg")])
    s.setDragOver(true)
    s.setOption("skipDuplicates", true)
    setImportOpen(false)
    expect(useAppStore.getState().ui.importDialogOpen).toBe(false)
    expect(useImportStore.getState().files).toEqual([])
    expect(useImportStore.getState().dragOver).toBe(false)
    expect(useImportStore.getState().skipDuplicates).toBe(true)
  })
})
