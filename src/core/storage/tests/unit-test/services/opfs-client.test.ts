/** The OPFS backend: when it may be used, and what it does about missing folders, broken JSON and failed writes. */
import "@/test/node-env"
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { OPFSClient } from "../../../services/opfs-client.service"
import { FakeDir } from "../../../../../test/fake-dir"

let root: FakeDir
let opfs: OPFSClient

beforeEach(async () => {
  root = new FakeDir()
  stubGlobal("navigator", { storage: { getDirectory: async () => root } })
  opfs = new OPFSClient()
  expect(await opfs.initialize()).toBe(true)
})
afterEach(() => unstubAllGlobals())

describe("initialize", () => {
  it("leaves no probe file behind", () => {
    expect([...root.files.keys()]).toEqual([])
    expect(opfs.available).toBe(true)
  })

  it.each([
    ["no storage API", {}],
    ["no getDirectory", { storage: {} }],
    ["getDirectory refuses", { storage: { getDirectory: () => Promise.reject(new DOMException("private")) } }]
  ])("is false with %s", async (_name, nav) => {
    stubGlobal("navigator", nav)
    const client = new OPFSClient()
    expect(await client.initialize()).toBe(false)
    expect(client.available).toBe(false)
  })

  it("is false when files cannot be written", async () => {
    const readOnly = { getFileHandle: async () => ({}) }
    stubGlobal("navigator", { storage: { getDirectory: async () => readOnly } })
    expect(await new OPFSClient().initialize()).toBe(false)
  })

  it("without a root nothing is written, found or deleted", async () => {
    const client = new OPFSClient()
    await expect(client.writeFile(["p"], "a", "x")).rejects.toThrow("OPFS unavailable")
    expect(await client.projectDir("p")).toBeNull()
    expect(await client.readFile(["p"], "a")).toBeNull()
    expect(await client.listDirs([])).toEqual([])
    await expect(client.deleteDir(["p"])).resolves.toBeUndefined()
  })
})

describe("folders and files", () => {
  it("creates the project folder and lists the folders only", async () => {
    expect((await opfs.projectDir("p")) as unknown).toBe(root.dirs.get("p"))
    await opfs.writeFile(["q"], "a.txt", "x")
    root.put("loose.txt", "x")
    expect(await opfs.listDirs([])).toEqual(["p", "q"])
    expect(await opfs.listDirs(["gone"])).toEqual([])
  })

  it("deleting what is not there does nothing, and deletes only what is named", async () => {
    await opfs.writeFile(["p", "thumbs"], "a.jpg", "x")
    await opfs.deleteFile(["gone"], "a.jpg")
    await opfs.deleteFile(["p", "thumbs"], "b.jpg")
    await opfs.deleteDir([])
    await opfs.deleteDir(["gone", "p"])
    await opfs.deleteDir(["p", "gone"])
    expect(await (await opfs.readFile(["p", "thumbs"], "a.jpg"))!.text()).toBe("x")
    await opfs.deleteDir(["p", "thumbs"])
    expect(await opfs.listDirs(["p"])).toEqual([])
  })
})

describe("JSON with a backup", () => {
  const write = (v: number) => opfs.atomicWriteJSON(["p"], "db.json", { v })
  const read = () => opfs.readJSON<{ v: number }>(["p"], "db.json")

  it("reads the backup when the main file is corrupt or gone, and null when neither parses", async () => {
    await write(1)
    await write(2)
    const dir = root.dirs.get("p")!
    dir.put("db.json", "{cut")
    expect(await read()).toEqual({ v: 1 })
    dir.files.delete("db.json")
    expect(await read()).toEqual({ v: 1 })
    dir.put("db.json.bak", "{cut")
    expect(await read()).toBeNull()
  })

  it("throws when the disk does not hold what was written", async () => {
    await write(1)
    const dir = root.dirs.get("p")!
    const put = dir.put.bind(dir)
    dir.put = (name, data) => put(name, name === "db.json" ? "{" : data)
    await expect(write(2)).rejects.toThrow("db.json could not be read back")
    expect(await read()).toEqual({ v: 1 })
  })

  it("keeps the old file when the write itself fails", async () => {
    await write(1)
    root.hooks.beforeClose = name => {
      if (name === "db.json") throw new DOMException("disk full", "QuotaExceededError")
    }
    await expect(write(2)).rejects.toThrow("disk full")
    expect(await read()).toEqual({ v: 1 })
  })
})
