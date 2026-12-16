// @vitest-environment node
/** Shards on their own: a backup that cannot be written is reported, and a broken shard falls back to what parses. */
import { describe, expect, it } from "vitest"
import { readShards, writeShards } from "../../../services/project-shards.service"
import type { ShardFiles } from "../../../types/storage.types"

/** The project's files in a map; `deny` makes a write fail. */
function disk(deny: (name: string) => boolean = () => false) {
  const map = new Map<string, string>()
  const files: ShardFiles = {
    read: async name => map.get(name) ?? null,
    write: async (name, text) => {
      if (deny(name)) throw new DOMException("disk full", "QuotaExceededError")
      map.set(name, text)
    },
    remove: async name => void map.delete(name)
  }
  return { map, files }
}

describe("writeShards", () => {
  it("writes the shard although its backup cannot be kept, and says so", async () => {
    let full = false
    const { map, files } = disk(name => full && name.endsWith(".bak"))
    const save = (id: string) => writeShards("s1", files, [{ id }], async () => null)
    ;(await save("a")).commit()
    full = true
    expect((await save("b")).backedUp).toBe(false)
    expect(JSON.parse(map.get("images-000.json")!)).toEqual([{ id: "b" }])
    expect(map.has("images-000.json.bak")).toBe(false)
  })

  it("throws when the shard does not read back as written", async () => {
    const { map, files } = disk()
    const cut: ShardFiles = { ...files, write: async name => void map.set(name, "[") }
    await expect(writeShards("s2", cut, [{ id: "a" }], async () => null)).rejects.toThrow("could not be read back")
  })
})

describe("readShards", () => {
  const meta = { images: "__rona_sharded__", imageChunks: 1, imageCount: 1 }

  it.each(["{cut", '{"not":"a list"}'])("takes the backup for a shard holding %s", async text => {
    const { map, files } = disk()
    map.set("images-000.json", text)
    map.set("images-000.json.bak", '[{"id":"a"}]')
    expect(await readShards("s3", files, meta)).toEqual({ images: [{ id: "a" }], missing: 0 })
  })

  it("counts the photos missing when neither copy is a list", async () => {
    const { map, files } = disk()
    map.set("images-000.json", "{cut")
    map.set("images-000.json.bak", "{cut")
    expect(await readShards("s4", files, meta)).toEqual({ images: [], missing: 1 })
  })
})
