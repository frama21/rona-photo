import { afterEach, describe, expect, it, vi } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { advanceTimers } from "@/test/wait"
import { downloadBlob, pickDirectory, saveBlob } from "@/shared/helpers"

afterEach(() => {
  vi.useRealTimers()
  unstubAllGlobals()
})

const blob = new Blob(["data"], { type: "text/plain" })

/** Stubs the object-URL calls and records the anchors that get clicked. */
function stubDownloads() {
  const revoked: string[] = []
  stubGlobal("URL", {
    createObjectURL: () => "blob:fake",
    revokeObjectURL: (u: string) => revoked.push(u)
  })
  const clicked: Array<{ href: string; download: string }> = []
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement
  ) {
    clicked.push({ href: this.href, download: this.download })
  })
  return { revoked, clicked, restore: () => click.mockRestore() }
}

describe("pickDirectory", () => {
  it("is null where the File System Access API is missing", async () => {
    expect(await pickDirectory()).toBeNull()
  })

  it("returns the chosen folder and asks for the given mode", async () => {
    const dir = { name: "shoot" }
    const picker = vi.fn(async (_opts: { id: string; mode: string }) => dir)
    stubGlobal("showDirectoryPicker", picker)
    expect(await pickDirectory()).toBe(dir as never)
    expect(picker).toHaveBeenLastCalledWith({ id: "rona-project", mode: "readwrite" })
    await pickDirectory("read")
    expect(picker).toHaveBeenLastCalledWith({ id: "rona-project", mode: "read" })
  })

  it("is null when the user cancels", async () => {
    stubGlobal("showDirectoryPicker", async () => {
      throw new DOMException("cancelled", "AbortError")
    })
    expect(await pickDirectory()).toBeNull()
  })
})

describe("saveBlob", () => {
  it("writes through the save-file picker and reports saved", async () => {
    const writes: Blob[] = []
    let closed = false
    const picker = vi.fn(async (_opts: { suggestedName: string }) => ({
      createWritable: async () => ({
        write: async (b: Blob) => void writes.push(b),
        close: async () => void (closed = true)
      })
    }))
    stubGlobal("showSaveFilePicker", picker)
    expect(await saveBlob(blob, "out.txt")).toBe("saved")
    expect(picker).toHaveBeenCalledWith({ suggestedName: "out.txt" })
    expect(writes).toEqual([blob])
    expect(closed).toBe(true)
  })

  it("reports cancelled when the user closes the picker, and downloads nothing", async () => {
    const dl = stubDownloads()
    stubGlobal("showSaveFilePicker", async () => {
      throw new DOMException("closed", "AbortError")
    })
    expect(await saveBlob(blob, "out.txt")).toBe("cancelled")
    expect(dl.clicked).toEqual([])
    dl.restore()
  })

  it("falls back to an anchor download when the picker fails otherwise or does not exist", async () => {
    const dl = stubDownloads()
    stubGlobal("showSaveFilePicker", async () => {
      throw new Error("SecurityError")
    })
    expect(await saveBlob(blob, "a.txt")).toBe("saved")
    stubGlobal("showSaveFilePicker", undefined)
    expect(await saveBlob(blob, "b.txt")).toBe("saved")
    expect(dl.clicked.map(c => c.download)).toEqual(["a.txt", "b.txt"])
    dl.restore()
  })
})

describe("downloadBlob", () => {
  it("clicks a download anchor and revokes the object URL after ten seconds", async () => {
    vi.useFakeTimers()
    const dl = stubDownloads()
    downloadBlob(blob, "photo.jpg")
    expect(dl.clicked).toEqual([{ href: "blob:fake", download: "photo.jpg" }])
    expect(dl.revoked).toEqual([])
    await advanceTimers(10_000)
    expect(dl.revoked).toEqual(["blob:fake"])
    dl.restore()
  })
})
