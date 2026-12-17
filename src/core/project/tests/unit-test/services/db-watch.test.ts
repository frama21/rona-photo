/** Whether the database changed outside this tab: only against a version this tab has noted. */
import { describe, it, expect } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { noteProjectDb, projectDbChanged } from "../../../services/db-watch.service"

const version = { now: "2" as string | null }
await mockModule("@/core/storage/services/storage.service", () => ({
  storage: { projectDBVersion: async () => version.now }
}))

describe("projectDbChanged", () => {
  it("compares with the noted version, and forgets it when there was no database", async () => {
    expect(await projectDbChanged("p", null)).toBe(false)
    noteProjectDb("p", "1")
    expect(await projectDbChanged("p", null)).toBe(true)
    version.now = null // the database is gone: nothing of someone else's to protect
    expect(await projectDbChanged("p", null)).toBe(false)
    version.now = "2"
    noteProjectDb("p", null)
    expect(await projectDbChanged("p", null)).toBe(false)
  })
})
