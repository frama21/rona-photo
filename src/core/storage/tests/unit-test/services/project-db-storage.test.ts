/** The project database on both backends: versions, the kept backups and copies, listing and deleting. */
import "@/test/node-env"
import { beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal } from "@/test/globals"
import { resetModules } from "@/test/modules"
import { FakeDir } from "../../../../../test/fake-dir"
import { keys, wipeIdb } from "../../../../../test/fake-idb"

await mockModule("idb-keyval", () => import("../../../../../test/fake-idb"))

let root: FakeDir
let db: typeof import("../../../services/project-db-storage.service").projectDbStorage
let journal: typeof import("../../../services/edit-journal.service")

const make = (images: unknown[] = []) => ({ id: "p", settings: { mode: "opfs" }, images })
const files = async () => ((await keys("rona-files/files")) as string[]).sort()

describe.each(["opfs", "idb"])("projectDbStorage on %s", backend => {
  beforeEach(async () => {
    resetModules()
    wipeIdb()
    root = new FakeDir()
    stubGlobal("navigator", backend === "opfs" ? { storage: { getDirectory: async () => root } } : {})
    db = (await import("../../../services/project-db-storage.service")).projectDbStorage
    journal = await import("../../../services/edit-journal.service")
  })

  const read = async (name: string): Promise<string | null> =>
    backend === "opfs"
      ? ((await root.dirs.get("p")?.text(name)) ?? null)
      : (((await (await import("../../../../../test/fake-idb")).get(`p/${name}`, "rona-files/files")) as
          string | undefined) ?? null)

  it("keeps the first pre-migration backup and never replaces it", async () => {
    await db.backupProjectDB("p", { v: 1 })
    await db.backupProjectDB("p", { v: 2 })
    expect(await read("project-db.v1.bak.json")).toBe('{"v":1}')
  })

  it("replaces a pre-migration backup that cannot be parsed", async () => {
    await db.backupProjectDB("p", { v: 1 })
    if (backend === "opfs") root.dirs.get("p")!.put("project-db.v1.bak.json", "{cut")
    else
      await (
        await import("../../../../../test/fake-idb")
      ).set("p/project-db.v1.bak.json", "{cut", "rona-files/files")
    await db.backupProjectDB("p", { v: 2 })
    expect(await read("project-db.v1.bak.json")).toBe('{"v":2}')
  })

  it("gives no version before a save, and a new one after every save", async () => {
    expect(await db.projectDBVersion("p")).toBeNull()
    await db.writeProjectDB("p", make())
    const first = await db.projectDBVersion("p")
    expect(await db.projectDBVersion("p")).toBe(first)
    await db.writeProjectDB("p", make([{ id: "a" }]))
    expect(first).toEqual(expect.any(String))
    expect(await db.projectDBVersion("p")).not.toBe(first)
  })

  it("keeps a losing version under a name made of the time, and answers null when it cannot be written", async () => {
    const at = new Date("2026-03-04T05:06:07.890Z")
    const name = "project-db.conflict-2026-03-04-05-06-07.json"
    expect(await db.writeConflictCopy("p", { v: 1 }, null, at)).toBe(name)
    expect(await read(name)).toBe('{"v":1}')
    const full = new DOMException("disk full", "QuotaExceededError")
    if (backend === "opfs")
      root.hooks.beforeClose = () => {
        throw full
      }
    else {
      const { idbFiles } = await import("../../../services/idb-client.service")
      vi.spyOn(idbFiles, "write").mockRejectedValue(full)
    }
    expect(await db.writeConflictCopy("p", { v: 2 }, null, new Date("2026-03-05T00:00:00Z"))).toBeNull()
    vi.restoreAllMocks()
  })

  it("removes the shards once the project is small enough for one file", async () => {
    const many = Array.from({ length: 1001 }, (_, i) => ({ id: `i${i}` }))
    await db.writeProjectDB("p", make(many))
    expect(await read("images-002.json")).not.toBeNull()
    await db.writeProjectDB("p", make([{ id: "a" }]))
    for (const n of ["000", "001", "002"]) expect(await read(`images-${n}.json`)).toBeNull()
    expect((await db.readProjectDB<ReturnType<typeof make>>("p"))!.images).toEqual([{ id: "a" }])
  })

  it("answers null for a project whose database is not JSON", async () => {
    await db.writeProjectDB("p", make())
    if (backend === "opfs") root.dirs.get("p")!.put("project-db.json", "{cut")
    else await (await import("../../../../../test/fake-idb")).set("p/project-db.json", "{cut", "rona-files/files")
    expect(await db.readProjectDB("p")).toBeNull()
  })

  it("lists the projects that have a database, and deleting one takes its files and journal with it", async () => {
    await db.writeProjectDB("p", make())
    await db.writeProjectDB("pp", make())
    journal.journalEdit("p", { n: 1 })
    journal.journalEdit("pp", { n: 2 })
    expect((await db.listProjects()).sort()).toEqual(["p", "pp"])
    await db.deleteProject("p")
    expect(await db.listProjects()).toEqual(["pp"])
    expect(await db.readProjectDB("p")).toBeNull()
    expect(await journal.takeJournal("p")).toEqual([])
    expect(await journal.takeJournal("pp")).toHaveLength(1)
    if (backend === "idb") {
      expect(await files()).toEqual(["pp/project-db.json"])
      expect(await db.projectDBVersion("p")).toBeNull()
    }
  })
})

describe("the backup of a folder project", () => {
  beforeEach(async () => {
    resetModules()
    stubGlobal("navigator", {})
    db = (await import("../../../services/project-db-storage.service")).projectDbStorage
  })

  it("is written into the folder once", async () => {
    const dir = new FakeDir("shoot")
    await db.backupProjectDB("p", { v: 1 }, dir.handle)
    await db.backupProjectDB("p", { v: 2 }, dir.handle)
    expect(await dir.text(".rona-db.v1.bak")).toBe('{"v":1}')
    expect(dir.log).toEqual([".rona-db.v1.bak"])
  })
})
