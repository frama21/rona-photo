import { mkdtemp, readFile, rm, writeFile, mkdir } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import "@/test/node-env"
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { auditDisk, projectRoot, readProject, writeMarks } from "../disk"
import { catalogStatus } from "../../src/core/entities/catalog/index"

let dir: string
const image = (id: string, path: string, extra: object = {}) => ({
  id,
  fileName: path.split("/").at(-1),
  relativePath: path,
  rating: 0,
  colorLabel: "none",
  flag: "none",
  keywords: [],
  dimensions: { width: 600, height: 400 },
  captureDate: "2026-01-01T00:00:00Z",
  exif: { camera: "X100", iso: 200 },
  processed: false,
  ...extra
})

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "rona-mcp-"))
  await mkdir(join(dir, "Venue"))
  await writeFile(join(dir, "one.jpg"), Buffer.alloc(2000, 1))
  await writeFile(join(dir, "Venue", "two.jpg"), Buffer.alloc(3000, 2))
  await writeFile(
    join(dir, ".rona-db.json"),
    JSON.stringify({
      id: "p1",
      name: "Shoot",
      images: [
        image("a", "one.jpg", { rating: 2 }),
        image("b", "Venue/two.jpg", { processed: true }),
        image("c", "gone.jpg")
      ]
    })
  )
})
afterEach(() => rm(dir, { recursive: true, force: true }))

const marks = (over: object = {}) =>
  ({ photos: [], addKeywords: [], removeKeywords: [], dryRun: false, ...over }) as never

describe("disk.ts without a tab", () => {
  it("reads the project database defensively", async () => {
    const p = await readProject(dir)
    expect(p.source).toBe("db")
    expect(p.name).toBe("Shoot")
    expect(p.photos.map(i => i.id)).toEqual(["a", "b", "c"])
    expect(p.photos[0]).toMatchObject({ rating: 2, exif: { camera: "X100", iso: 200 } })
    expect(p.photos[1].processed).toBe(true)
    expect(p.catalog.status).toBe("none")
  })

  it("rejects a relative path and a file", async () => {
    await expect(projectRoot("relative/path")).rejects.toHaveProperty("code", "INVALID")
    await expect(projectRoot(join(dir, "one.jpg"))).rejects.toHaveProperty("code", "NOT_FOUND")
  })

  it("a folder RONA never opened is scanned: images only, subfolders, no dot names, marks joined from the catalog", async () => {
    await rm(join(dir, ".rona-db.json"))
    await writeFile(join(dir, "notes.txt"), "x")
    await writeFile(join(dir, ".hidden.jpg"), "x")
    await mkdir(join(dir, ".trash"))
    await writeFile(join(dir, ".trash", "t.jpg"), "x")
    await writeFile(join(dir, "Venue", "raw1.CR2"), Buffer.alloc(900, 3))
    let p = await readProject(dir)
    expect(p.source).toBe("disk-scan")
    expect(p.photos.map(i => i.relativePath)).toEqual(["one.jpg", "Venue/raw1.CR2", "Venue/two.jpg"])
    expect(p.photos[0]).toMatchObject({ id: "one.jpg", rating: 0, flag: "none", exif: {} })
    const r = await writeMarks(
      p,
      [p.photos[0], p.photos[2]],
      marks({ rating: 4, flag: "pick", addKeywords: ["k"] })
    )
    expect(r.changed).toBe(2)
    const text = await readFile(join(dir, ".creative-suite.json"), "utf8")
    expect(catalogStatus(text)).toBe("valid")
    expect(JSON.parse(text).writer.app).toBe("rona-photo")
    p = await readProject(dir)
    expect(p.photos.map(i => [i.relativePath, i.rating, i.flag])).toEqual([
      ["one.jpg", 4, "pick"],
      ["Venue/raw1.CR2", 0, "none"],
      ["Venue/two.jpg", 4, "pick"]
    ])
    // a damaged database falls back to the scan too
    await writeFile(join(dir, ".rona-db.json"), "{ nope")
    expect((await readProject(dir)).source).toBe("disk-scan")
  })

  it("writes marks to a new catalog as rona-photo, valid, with a fingerprint", async () => {
    const p = await readProject(dir)
    const r = await writeMarks(
      p,
      [p.photos[0], p.photos[2]],
      marks({ rating: 5, flag: "pick", label: "red", addKeywords: ["best"] })
    )
    expect(r.changed).toBe(1)
    expect(r.skipped).toEqual(["gone.jpg"]) // a photo whose file is missing gets no entry
    const text = await readFile(join(dir, ".creative-suite.json"), "utf8")
    expect(catalogStatus(text)).toBe("valid")
    const c = JSON.parse(text)
    expect(c.writer.app).toBe("rona-photo")
    expect(c.revision).toBe(1)
    const [e] = Object.values(c.files) as Array<Record<string, unknown>>
    expect(e).toMatchObject({
      path: "one.jpg",
      rating: 5,
      flag: "pick",
      colorLabel: "red",
      keywords: ["best"],
      size: 2000
    })
    expect(String(e.fp).startsWith("2000:")).toBe(true)
    // The next read sees the catalog's marks over the database's.
    expect((await readProject(dir)).photos[0]).toMatchObject({ rating: 5, flag: "pick", colorLabel: "red" })
  })

  it("merges with another app's catalog: revision + 1, a .bak of the old file, other entries kept", async () => {
    const other = {
      app: "creative-suite",
      schemaVersion: 1,
      revision: 7,
      updatedAt: "2026-01-01T00:00:00.000Z",
      writer: { app: "nata-sort", version: "1" },
      ext: { nata: { x: 1 } },
      collections: [],
      files: {
        f1: {
          path: "Venue/two.jpg",
          size: 3000,
          mtime: 1,
          fp: "3000:a:b:c",
          rating: 3,
          colorLabel: null,
          flag: null,
          keywords: ["k"]
        }
      }
    }
    await writeFile(join(dir, ".creative-suite.json"), JSON.stringify(other))
    const p = await readProject(dir)
    await writeMarks(p, [p.photos[0]], marks({ rating: 4 }))
    const c = JSON.parse(await readFile(join(dir, ".creative-suite.json"), "utf8"))
    expect(c.revision).toBe(8)
    expect(c.schemaVersion).toBe(2) // a v1 catalogue another app wrote is rewritten as v2
    expect(c.ext).toEqual({ nata: { x: 1 } })
    expect(c.files.f1.rating).toBe(3)
    expect(Object.keys(c.files)).toHaveLength(2)
    expect(JSON.parse(await readFile(join(dir, ".creative-suite.json.bak"), "utf8")).revision).toBe(7)
  })

  it("writes a custom hex label into a v2 catalog and reads it back; the database label is checked on read", async () => {
    const p = await readProject(dir)
    await writeMarks(p, [p.photos[0]], marks({ label: "#14b8a6" }))
    const text = await readFile(join(dir, ".creative-suite.json"), "utf8")
    expect(catalogStatus(text)).toBe("valid")
    const c = JSON.parse(text)
    expect([c.schemaVersion, Object.values(c.files)[0]]).toMatchObject([2, { colorLabel: "#14b8a6" }])
    expect((await readProject(dir)).photos[0].colorLabel).toBe("#14b8a6")
    // no catalog entry: the database says it, but only a preset or a canonical hex counts
    await rm(join(dir, ".creative-suite.json"))
    await writeFile(
      join(dir, ".rona-db.json"),
      JSON.stringify({
        images: [
          image("a", "one.jpg", { colorLabel: "#ff00aa" }),
          image("b", "Venue/two.jpg", { colorLabel: "#FF00AA" }),
          image("c", "gone.jpg", { colorLabel: "blue" })
        ]
      })
    )
    expect((await readProject(dir)).photos.map(i => i.colorLabel)).toEqual(["#ff00aa", "none", "blue"])
  })

  it("updates an existing entry in place and removes keywords", async () => {
    const p = await readProject(dir)
    await writeMarks(p, [p.photos[0]], marks({ rating: 2, addKeywords: ["a", "b"] }))
    const p2 = await readProject(dir)
    await writeMarks(p2, [p2.photos[0]], marks({ removeKeywords: ["a"], flag: "reject" }))
    const c = JSON.parse(await readFile(join(dir, ".creative-suite.json"), "utf8"))
    expect(Object.keys(c.files)).toHaveLength(1)
    expect(Object.values(c.files)[0]).toMatchObject({ keywords: ["b"], flag: "reject", rating: 2 })
  })

  it("never writes a read-only or damaged catalog", async () => {
    await writeFile(join(dir, ".creative-suite.json"), JSON.stringify({ app: "creative-suite", schemaVersion: 9 }))
    let p = await readProject(dir)
    expect(p.catalog.status).toBe("readonly")
    await expect(writeMarks(p, [p.photos[0]], marks({ rating: 1 }))).rejects.toHaveProperty("code", "FAILED")
    await writeFile(join(dir, ".creative-suite.json"), "{ broken")
    p = await readProject(dir)
    expect(p.catalog.status).toBe("corrupt")
    await expect(writeMarks(p, [p.photos[0]], marks({ rating: 1 }))).rejects.toHaveProperty("code", "FAILED")
    expect(await readFile(join(dir, ".creative-suite.json"), "utf8")).toBe("{ broken")
  })

  it("does not touch a path that leaves the folder", async () => {
    await writeFile(
      join(dir, ".rona-db.json"),
      JSON.stringify({ id: "p1", name: "S", images: [image("x", "../../etc/passwd")] })
    )
    const p = await readProject(dir)
    const r = await writeMarks(p, p.photos, marks({ rating: 1 }))
    expect(r).toEqual({ changed: 0, skipped: ["../../etc/passwd"] })
  })

  it("keeps the audit log to 1000 lines", async () => {
    for (let i = 0; i < 3; i++)
      await auditDisk(dir, { tool: "set_marks", params: { photos: ["a"] }, ok: i !== 1, text: `n${i}` })
    const lines = (await readFile(join(dir, ".rona-mcp-log.jsonl"), "utf8"))
      .trim()
      .split("\n")
      .map(l => JSON.parse(l))
    expect(lines).toHaveLength(3)
    expect(lines[1]).toMatchObject({ tool: "set_marks", ok: false, error: "n1" })
    await writeFile(
      join(dir, ".rona-mcp-log.jsonl"),
      Array.from({ length: 1000 }, (_, i) => JSON.stringify({ i })).join("\n") + "\n"
    )
    await auditDisk(dir, { tool: "t", params: {}, ok: true, text: "last" })
    const after = (await readFile(join(dir, ".rona-mcp-log.jsonl"), "utf8")).trim().split("\n")
    expect(after).toHaveLength(1000)
    expect(JSON.parse(after.at(-1)!).summary).toBe("last")
    expect(JSON.parse(after[0]).i).toBe(1)
  })
})
