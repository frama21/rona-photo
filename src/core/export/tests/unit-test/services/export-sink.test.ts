import { afterEach, describe, expect, it, vi } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { openSink } from "../../../services/export-sink.service"
import type { PhotoExportJob } from "../../../types/export-job.types"
import { FakeDir } from "../../../../../test/fake-dir"

const opfsJob = { jobId: "job", target: { kind: "opfs", fileName: "a.jpg" } } as unknown as PhotoExportJob
const bytes = new TextEncoder().encode("abc")
const stubRoot = (root: unknown) => stubGlobal("navigator", { storage: { getDirectory: async () => root } })

afterEach(() => unstubAllGlobals())

describe("openSink", () => {
  it("streams into the picked file and reads it back", async () => {
    const dir = new FakeDir()
    const handle = await dir.getFileHandle("a.jpg", { create: true })
    const sink = await openSink({ target: { kind: "handle", handle } } as unknown as PhotoExportJob, "x", 1)
    await sink.write(bytes) // the memory limit does not apply to a real file
    expect(await (await sink.close()).text()).toBe("abc")
    expect(await dir.text("a.jpg")).toBe("abc")
  })

  it("writes downloads into the job's OPFS folder through a sync access handle", async () => {
    const written: number[] = []
    const handle = {
      truncate: vi.fn(),
      flush: vi.fn(),
      close: vi.fn(),
      write: (b: Uint8Array) => (written.push(...b), b.byteLength)
    }
    const path: string[] = []
    const dir = (): unknown => ({
      getDirectoryHandle: async (name: string) => (path.push(name), dir()),
      getFileHandle: async (name: string) => (
        path.push(name),
        { createSyncAccessHandle: async () => handle, getFile: async () => new File(["abc"], name) }
      )
    })
    stubRoot(dir())
    const sink = await openSink(opfsJob, "image/jpeg", 1)
    await sink.write(bytes)
    expect((await sink.close()).type).toBe("image/jpeg")
    expect(path).toEqual([".export-out", "job", "a.jpg"])
    expect(written).toEqual([...bytes])
  })

  it.each([
    ["no sync access handles", new FakeDir()],
    ["no OPFS", undefined]
  ])("falls back to bounded memory with %s", async (_name, root) => {
    stubRoot(root)
    const sink = await openSink(opfsJob, "image/jpeg", 3)
    await sink.write(bytes)
    await expect(sink.write(bytes)).rejects.toHaveProperty("name", "ExportStorageError")
  })
})
