/** The Import dialog's parts: drop zone, options, staged list, progress, project notice, header and footer. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { resetStore } from "@/test/store-test-utils"
import { FakeDir } from "@/test/fake-dir"
import { Dialog, DialogContent } from "@/shared/components/ui"
import type { ImportSummary } from "@/shared/services/catalog"

const toast = vi.fn<(options: { type: string; title: string; description?: string }) => void>()
await mockModule("@/shared/components/ui", async real => ({ ...real, toast }))
const importFiles = vi.fn<(queue: unknown[], options: { skipDuplicates: boolean }) => Promise<ImportSummary>>()
const createOpfsProject = vi.fn<(name: string) => Promise<void>>()
await mockModule("@/shared/services/catalog", async real => ({ ...real, importFiles, createOpfsProject }))

import { useAppStore } from "@/app/stores"
import {
  DropZone,
  ImportFooter,
  ImportHeader,
  ImportOptions,
  ImportProgress,
  NoProjectNotice,
  StagedFiles
} from "@/features/import/components"
import { useImportStore } from "@/features/import/stores"

const scanned = (name: string, size = 1) => ({ file: new File(["x".repeat(size)], name), relativePath: name })
const summary = (over: Partial<ImportSummary> = {}): ImportSummary => ({
  imported: 2,
  skippedDuplicates: 0,
  unsupported: 0,
  rawCataloged: 0,
  errors: [],
  importedIds: [],
  cancelled: false,
  ...over
})
const stagedNames = () => useImportStore.getState().files.map(f => f.relativePath)

beforeEach(() => {
  resetStore()
  useImportStore.setState(useImportStore.getInitialState(), true)
  toast.mockReset()
  importFiles.mockReset()
  createOpfsProject.mockReset()
})
afterEach(() => {
  cleanup()
  unstubAllGlobals()
})

describe("ImportHeader", () => {
  it("titles the dialog and says what it does", () => {
    render(<ImportHeader />, { wrapper: DialogShell })
    expect(screen.getByText("Import photos")).toBeInTheDocument()
    expect(screen.getByText("Add photos to your catalog from files or folders.")).toBeInTheDocument()
  })
})

describe("ImportOptions", () => {
  it("toggles each option in the import store", () => {
    render(<ImportOptions />)
    const sub = screen.getByRole("checkbox", { name: "Include subfolders" })
    const sidecars = screen.getByRole("checkbox", { name: "Read edits from .xmp / .rona.json sidecars" })
    const dupes = screen.getByRole("checkbox", { name: "Don't import suspected duplicates" })
    expect([sub, sidecars, dupes].map(c => c.getAttribute("aria-checked"))).toEqual(["true", "true", "false"])
    fireEvent.click(sub)
    fireEvent.click(sidecars)
    fireEvent.click(dupes)
    const s = useImportStore.getState()
    expect([s.includeSubfolders, s.readSidecars, s.skipDuplicates]).toEqual([false, false, true])
    expect(screen.getByRole("checkbox", { name: "Include subfolders" }).getAttribute("aria-checked")).toBe("false")
  })
})

describe("StagedFiles", () => {
  it("is hidden from assistive tech while nothing is staged", () => {
    const { container } = render(<StagedFiles />)
    expect(container.firstElementChild?.getAttribute("aria-hidden")).toBe("true")
    expect(screen.getByText("0 photos ready to import")).toBeInTheDocument()
  })

  it("counts the staged photos and clears them", () => {
    act(() => useImportStore.getState().addFiles([scanned("a.jpg"), scanned("b.jpg")]))
    const { container } = render(<StagedFiles />)
    expect(container.firstElementChild?.getAttribute("aria-hidden")).toBeNull()
    expect(screen.getByText("2 photos ready to import")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Clear staged files" }))
    expect(useImportStore.getState().files).toEqual([])
  })

  it("hides the row again while importing, and takes the button out of the tab order", () => {
    act(() => {
      useImportStore.getState().addFiles([scanned("a.jpg")])
      useImportStore.getState().setImporting(true)
    })
    const { container } = render(<StagedFiles />)
    expect(container.firstElementChild?.getAttribute("aria-hidden")).toBe("true")
    expect(screen.getByRole("button", { name: "Clear staged files", hidden: true }).tabIndex).toBe(-1)
  })
})

describe("ImportProgress", () => {
  it("shows nothing without a running import", () => {
    const { container } = render(<ImportProgress />)
    expect(container.firstChild).toBeNull()
  })

  it("shows the running import's label and progress, ignoring other operations", () => {
    const { status } = useAppStore.getState()
    act(() => {
      status.startOperation("export-1", "Exporting")
      status.startOperation("import-1", "Importing 3 photos")
      status.updateOperation("import-1", 40)
    })
    render(<ImportProgress />)
    expect(screen.getByText("Importing 3 photos")).toBeInTheDocument()
    expect(screen.queryByText("Exporting")).toBeNull()
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("40")
  })

  it("does not show an import that has finished", () => {
    const { status } = useAppStore.getState()
    act(() => {
      status.startOperation("import-1", "Importing")
      status.completeOperation("import-1")
    })
    const { container } = render(<ImportProgress />)
    expect(container.firstChild).toBeNull()
  })
})

describe("NoProjectNotice", () => {
  it("is not shown while a project is open", () => {
    const { container } = render(<NoProjectNotice />)
    expect(container.firstChild).toBeNull()
  })

  it("offers to create a browser project and confirms with a toast", async () => {
    act(() => useAppStore.getState().catalog.closeProject())
    let finish!: () => void
    createOpfsProject.mockReturnValue(new Promise<void>(r => (finish = r)))
    render(<NoProjectNotice />)
    expect(screen.getByText("No project is open. Create one to start importing.")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Create project" }))
    expect(createOpfsProject).toHaveBeenCalledWith("My Photos")
    expect((screen.getByRole("button", { name: "Create project" }) as HTMLButtonElement).disabled).toBe(true)
    await act(async () => finish())
    expect(toast).toHaveBeenCalledWith({ type: "success", title: 'Project "My Photos" created' })
    expect((screen.getByRole("button", { name: "Create project" }) as HTMLButtonElement).disabled).toBe(false)
  })

  it("reports why a project could not be created and lets the user retry", async () => {
    act(() => useAppStore.getState().catalog.closeProject())
    createOpfsProject.mockRejectedValue(new Error("quota exceeded"))
    render(<NoProjectNotice />)
    fireEvent.click(screen.getByRole("button", { name: "Create project" }))
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1))
    expect(toast).toHaveBeenCalledWith({
      type: "error",
      title: "Could not create project",
      description: "quota exceeded"
    })
    expect((screen.getByRole("button", { name: "Create project" }) as HTMLButtonElement).disabled).toBe(false)
  })
})

describe("ImportFooter", () => {
  const stage = (...names: string[]) => act(() => useImportStore.getState().addFiles(names.map(n => scanned(n))))
  const importButton = () => screen.getByRole("button", { name: /^Import|Importing/ }) as HTMLButtonElement

  beforeEach(() => act(() => useAppStore.getState().ui.setImportDialogOpen(true)))

  it("has nothing to import until photos are staged", () => {
    render(<ImportFooter />)
    expect(importButton().textContent).toBe("Import")
    expect(importButton().disabled).toBe(true)
  })

  it("stays disabled without a project", () => {
    stage("a.jpg")
    act(() => useAppStore.getState().catalog.closeProject())
    render(<ImportFooter />)
    expect(importButton().disabled).toBe(true)
  })

  it("Cancel closes the dialog and drops the staged files", () => {
    stage("a.jpg")
    render(<ImportFooter />)
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    expect(useAppStore.getState().ui.importDialogOpen).toBe(false)
    expect(useImportStore.getState().files).toEqual([])
  })

  it("imports the staged files, closes the dialog at once and reports success", async () => {
    stage("a.jpg", "b.jpg")
    let finish!: (s: ImportSummary) => void
    importFiles.mockReturnValue(new Promise(r => (finish = r)))
    render(<ImportFooter />)
    expect(importButton().textContent).toBe("Import 2 photos")
    fireEvent.click(importButton())
    expect(importFiles).toHaveBeenCalledTimes(1)
    expect(importFiles.mock.calls[0]![0]).toHaveLength(2)
    expect(importFiles.mock.calls[0]![1]).toEqual({ skipDuplicates: false })
    expect(useImportStore.getState().files).toEqual([])
    expect(useAppStore.getState().ui.importDialogOpen).toBe(false)
    expect(importButton().textContent).toBe("Importing…")
    expect(importButton().disabled).toBe(true)
    await act(async () => finish(summary()))
    expect(toast).toHaveBeenCalledWith({ type: "success", title: "Imported 2 photos", description: undefined })
    expect(useImportStore.getState().importing).toBe(false)
  })

  it("passes sidecars only when they are read, and the skip-duplicates choice", async () => {
    act(() => {
      useImportStore.getState().addFiles([{ ...scanned("a.jpg"), sidecar: { xmp: new File(["x"], "a.xmp") } }])
      useImportStore.getState().setOption("skipDuplicates", true)
    })
    importFiles.mockResolvedValue(summary({ imported: 1 }))
    const { unmount } = render(<ImportFooter />)
    fireEvent.click(importButton())
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1))
    expect((importFiles.mock.calls[0]![0] as Array<{ sidecar?: unknown }>)[0]!.sidecar).toBeDefined()
    expect(importFiles.mock.calls[0]![1]).toEqual({ skipDuplicates: true })
    unmount()

    act(() => {
      useImportStore.getState().addFiles([{ ...scanned("b.jpg"), sidecar: { xmp: new File(["x"], "b.xmp") } }])
      useImportStore.getState().setOption("readSidecars", false)
    })
    render(<ImportFooter />)
    fireEvent.click(importButton())
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(2))
    const queue = importFiles.mock.calls[1]![0] as Array<Record<string, unknown>>
    expect(Object.keys(queue[0]!).sort()).toEqual(["file", "relativePath"])
  })

  it("warns, with the details, when some files failed or were skipped", async () => {
    stage("a.jpg")
    importFiles.mockResolvedValue(
      summary({ imported: 1, skippedDuplicates: 1, errors: [{ file: "c.jpg", message: "corrupt" }] })
    )
    render(<ImportFooter />)
    fireEvent.click(importButton())
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1))
    expect(toast.mock.calls[0]![0].type).toBe("warning")
    expect(toast.mock.calls[0]![0].description).toContain("corrupt")
  })

  it("says the import was cancelled, with how many made it", async () => {
    stage("a.jpg")
    importFiles.mockResolvedValue(summary({ imported: 1, cancelled: true }))
    render(<ImportFooter />)
    fireEvent.click(importButton())
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1))
    expect(toast.mock.calls[0]![0].type).toBe("warning")
    expect(toast.mock.calls[0]![0].title).toMatch(/cancel/i)
  })

  it("reports a failed import and lets the user try again", async () => {
    stage("a.jpg")
    importFiles.mockRejectedValue(new Error("disk full"))
    render(<ImportFooter />)
    fireEvent.click(importButton())
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1))
    expect(toast).toHaveBeenCalledWith({ type: "error", title: "Import failed", description: "disk full" })
    expect(useImportStore.getState().importing).toBe(false)
  })

  it("ignores a click when nothing is staged", () => {
    render(<ImportFooter />)
    fireEvent.click(importButton())
    expect(importFiles).not.toHaveBeenCalled()
  })
})

describe("DropZone", () => {
  /** A drop event's data transfer holding the given files. */
  const dropOf = (...files: File[]) => ({
    dataTransfer: {
      items: files.map(f => ({ kind: "file", webkitGetAsEntry: () => null, getAsFile: () => f }))
    }
  })
  const zone = () => screen.getByRole("group")

  it("highlights while a drag is over it and clears when it leaves", () => {
    render(<DropZone />)
    fireEvent.dragOver(zone())
    expect(useImportStore.getState().dragOver).toBe(true)
    expect(zone().className).toContain("pointer-fine:border-selection")
    fireEvent.dragLeave(zone())
    expect(useImportStore.getState().dragOver).toBe(false)
  })

  it("stages dropped photos and their sidecars, dropping other files", async () => {
    render(<DropZone />)
    fireEvent.drop(
      zone(),
      dropOf(new File(["a"], "a.jpg"), new File(["x"], "a.xmp"), new File(["n"], "notes.txt"))
    )
    await waitFor(() => expect(stagedNames()).toEqual(["a.jpg"]))
    expect(useImportStore.getState().files[0]!.sidecar?.xmp?.name).toBe("a.xmp")
    expect(useImportStore.getState().dragOver).toBe(false)
  })

  it("keeps dropped sidecars out of the list when sidecars are not read", async () => {
    act(() => useImportStore.getState().setOption("readSidecars", false))
    render(<DropZone />)
    fireEvent.drop(zone(), dropOf(new File(["a"], "a.jpg"), new File(["x"], "a.xmp")))
    await waitFor(() => expect(stagedNames()).toEqual(["a.jpg"]))
    expect(useImportStore.getState().files[0]!.sidecar).toBeUndefined()
  })

  it("stages nothing when the drop holds no photos", async () => {
    render(<DropZone />)
    fireEvent.drop(zone(), dropOf(new File(["n"], "notes.txt")))
    await act(async () => {})
    expect(useImportStore.getState().files).toEqual([])
    expect(toast).not.toHaveBeenCalled()
  })

  it("reports a dropped folder that cannot be read, and still stages the rest", async () => {
    render(<DropZone />)
    const broken = {
      isFile: false,
      isDirectory: true,
      createReader: () => ({ readEntries: (_ok: unknown, fail: (e: Error) => void) => fail(new Error("denied")) })
    }
    fireEvent.drop(zone(), {
      dataTransfer: { items: [{ kind: "file", webkitGetAsEntry: () => broken, getAsFile: () => null }] }
    })
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1))
    expect(toast).toHaveBeenCalledWith({ type: "error", title: "Could not read some dropped items" })
    expect(useImportStore.getState().files).toEqual([])
  })

  it("opens the file picker from Select from computer, and stages the chosen photos", () => {
    const { container } = render(<DropZone />)
    const input = container.querySelector<HTMLInputElement>("#import-file-input")!
    const open = vi.fn()
    input.click = open
    fireEvent.click(screen.getByRole("button", { name: /Select from computer/ }))
    expect(open).toHaveBeenCalledTimes(1)
    fireEvent.change(input, { target: { files: [new File(["a"], "a.jpg"), new File(["n"], "notes.txt")] } })
    expect(stagedNames()).toEqual(["a.jpg"])
  })

  it("ignores a closed picker with no files", () => {
    const { container } = render(<DropZone />)
    fireEvent.change(container.querySelector<HTMLInputElement>("#import-file-input")!, { target: { files: [] } })
    expect(useImportStore.getState().files).toEqual([])
  })

  it("offers no folder button where the browser cannot pick folders", () => {
    render(<DropZone />)
    expect(screen.queryByRole("button", { name: /Select folder/ })).toBeNull()
  })

  describe("folder picker", () => {
    const withPicker = (picker: () => Promise<unknown>) => stubGlobal("showDirectoryPicker", picker)
    const pick = () => fireEvent.click(screen.getByRole("button", { name: /Select folder/ }))

    it("stages every photo of the picked folder, including subfolders by default", async () => {
      const root = new FakeDir("shoot")
      root.put("a.jpg", "a")
      root.put("notes.txt", "n")
      const sub = await root.getDirectoryHandle("day2", { create: true })
      sub.put("b.jpg", "b")
      withPicker(async () => root.handle)
      render(<DropZone />)
      pick()
      await waitFor(() => expect(stagedNames().sort()).toEqual(["a.jpg", "day2/b.jpg"]))
    })

    it("leaves subfolders out when the option is off", async () => {
      const root = new FakeDir("shoot")
      root.put("a.jpg", "a")
      ;(await root.getDirectoryHandle("day2", { create: true })).put("b.jpg", "b")
      withPicker(async () => root.handle)
      act(() => useImportStore.getState().setOption("includeSubfolders", false))
      render(<DropZone />)
      pick()
      await waitFor(() => expect(stagedNames()).toEqual(["a.jpg"]))
    })

    it("says so when the folder has no importable photos", async () => {
      const root = new FakeDir("empty")
      root.put("notes.txt", "n")
      withPicker(async () => root.handle)
      render(<DropZone />)
      pick()
      await waitFor(() => expect(toast).toHaveBeenCalledTimes(1))
      expect(toast).toHaveBeenCalledWith({ type: "info", title: "No importable photos found in that folder" })
      expect(useImportStore.getState().files).toEqual([])
    })

    it("does nothing when the picker is cancelled", async () => {
      withPicker(async () => {
        throw new DOMException("cancelled", "AbortError")
      })
      render(<DropZone />)
      pick()
      await act(async () => {})
      expect(toast).not.toHaveBeenCalled()
      expect(useImportStore.getState().files).toEqual([])
    })

    it("reports a folder that cannot be read", async () => {
      withPicker(async () => ({
        kind: "directory",
        name: "locked",
        // eslint-disable-next-line require-yield
        async *entries() {
          throw new Error("denied")
        }
      }))
      render(<DropZone />)
      pick()
      await waitFor(() => expect(toast).toHaveBeenCalledTimes(1))
      expect(toast).toHaveBeenCalledWith({ type: "error", title: "Could not read the selected folder" })
    })
  })
})

/** The header's title and description are dialog parts: they need an open dialog around them. */
function DialogShell({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <Dialog open>
      <DialogContent>{children}</DialogContent>
    </Dialog>
  )
}
