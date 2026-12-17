/** The recent-project list: newest first, ten at most, without duplicates. */
import { describe, it, expect } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { addRecent, readRecents, removeRecent } from "../../../services/recent-projects.service"
import type { RecentProject } from "@/core/entities/project-db"

const kv = new Map<string, unknown>()
await mockModule("@/core/storage/services/idb-client.service", () => ({
  idbKV: { get: async (k: string) => kv.get(k), set: async (k: string, v: unknown) => void kv.set(k, v) }
}))

const project = (id: string) => ({ id, name: id }) as unknown as RecentProject
const ids = async () => (await readRecents()).map(r => r.id)

describe("recent projects", () => {
  it("moves a reopened project to the top, keeps ten, and takes one out", async () => {
    expect(await readRecents()).toEqual([])
    for (let i = 0; i < 11; i++) await addRecent(project(`p${i}`))
    await addRecent(project("p5"))
    expect(await ids()).toEqual(["p5", "p10", "p9", "p8", "p7", "p6", "p4", "p3", "p2", "p1"])
    await removeRecent("p10")
    await removeRecent("gone")
    expect(await ids()).toEqual(["p5", "p9", "p8", "p7", "p6", "p4", "p3", "p2", "p1"])
  })
})
