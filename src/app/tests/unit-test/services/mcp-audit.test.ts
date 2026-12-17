/** The AI agent's audit log: one JSON line per call in the project's own folder, cut to the last 1000, never failing the call. */
import { beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { useAppStore } from "@/app/stores"
import { MCP_LOG_FILENAME, MCP_LOG_MAX_LINES } from "@/core/entities/mcp-bridge"
import { auditLog } from "../../../services/mcp-bridge/mcp-audit.service"
import { FakeDir } from "../../../../test/fake-dir"

const opfs = { dir: null as FakeDir | null }
const picked = { dir: null as FakeDir | null }
const asHandle = (dir: FakeDir | null) => dir as unknown as FileSystemDirectoryHandle | null
await mockModule("@/core/storage/services/storage.service", () => ({
  storage: { opfsProjectDir: async () => asHandle(opfs.dir) }
}))
await mockModule("@/shared/services/catalog", () => ({ getProjectDirHandle: async () => asHandle(picked.dir) }))

/** Opens a project of the given mode in the store. */
const openProject = (projectMode: "opfs" | "directory") =>
  useAppStore.setState(s => ({ catalog: { ...s.catalog, projectId: "p1", projectMode } }))
const lines = async (dir: FakeDir) => (await dir.text(MCP_LOG_FILENAME))!.split("\n").filter(Boolean)

beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState(), true)
  opfs.dir = new FakeDir("opfs")
  picked.dir = new FakeDir("shoot")
})

describe("auditLog", () => {
  it("writes nothing while no project is open or the project has no folder", async () => {
    await auditLog({ tool: "get_status", params: {}, ok: true, text: "no project" })
    expect(await opfs.dir!.text(MCP_LOG_FILENAME)).toBeNull()
    openProject("opfs")
    opfs.dir = null
    await expect(auditLog({ tool: "get_status", params: {}, ok: true, text: "x" })).resolves.toBeUndefined()
    expect(picked.dir!.files.size).toBe(0)
  })

  it("logs a call in the OPFS folder, with its summary when it worked and its error when it did not", async () => {
    openProject("opfs")
    await auditLog({ tool: "set_marks", params: { photos: ["a"] }, ok: true, text: "marked 1" })
    await auditLog({ tool: "undo", params: {}, ok: false, text: "NOT_FOUND: nothing to undo" })
    const [first, second] = (await lines(opfs.dir!)).map(l => JSON.parse(l))
    expect(first).toMatchObject({ tool: "set_marks", ok: true, summary: "marked 1" })
    expect(first).not.toHaveProperty("error")
    expect(second).toMatchObject({ tool: "undo", ok: false, error: "NOT_FOUND: nothing to undo" })
    expect(second).not.toHaveProperty("summary")
    expect(Date.parse(first.at)).not.toBeNaN()
  })

  it("logs a folder project in the folder the user picked", async () => {
    openProject("directory")
    await auditLog({ tool: "get_status", params: {}, ok: true, text: "project Trip" })
    expect(await lines(picked.dir!)).toHaveLength(1)
    expect(opfs.dir!.files.size).toBe(0)
  })

  it("keeps only the last lines of the log", async () => {
    openProject("opfs")
    const old = Array.from({ length: MCP_LOG_MAX_LINES }, (_, i) => `{"n":${i}}`).join("\n") + "\n"
    opfs.dir!.put(MCP_LOG_FILENAME, old)
    await auditLog({ tool: "undo", params: {}, ok: true, text: "new" })
    const kept = await lines(opfs.dir!)
    expect(kept).toHaveLength(MCP_LOG_MAX_LINES)
    expect([kept[0], JSON.parse(kept.at(-1)!).tool]).toEqual(['{"n":1}', "undo"])
  })

  it("warns instead of failing when the log cannot be written, and still logs the next call", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    openProject("opfs")
    opfs.dir!.hooks.beforeClose = () => {
      throw new Error("disk full")
    }
    await expect(auditLog({ tool: "undo", params: {}, ok: true, text: "x" })).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalledTimes(1)
    opfs.dir!.hooks.beforeClose = undefined
    await auditLog({ tool: "undo", params: {}, ok: true, text: "y" })
    expect(await lines(opfs.dir!)).toHaveLength(1)
    warn.mockRestore()
  })
})
