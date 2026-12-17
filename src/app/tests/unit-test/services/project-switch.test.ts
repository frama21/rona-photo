import { describe, it, expect, vi, beforeEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { resetModules } from "@/test/modules"

// The recent list reads its key-value store directly, not through the storage facade.
await mockModule("idb-keyval", () => import("../../../../test/fake-idb"))
await mockModule("@/core/storage/services/storage.service", () => ({
  storage: {
    opfsProjectDir: async () => null,
    projectDBVersion: async () => "1:1",
    writeProjectDB: vi.fn(async () => ({ backedUp: true })),
    releaseUrls: vi.fn(),
    kv: { get: vi.fn(async () => []), set: vi.fn(async () => undefined) }
  }
}))

describe("onProjectSwitch (renderers are disposed without catalog importing rendering)", () => {
  beforeEach(() => resetModules())

  it("runs every registered hook, in order, each time a project is loaded", async () => {
    const { onProjectSwitch, createOpfsProject } =
      await import("@/shared/services/catalog/services/project.service")
    const calls: string[] = []
    onProjectSwitch(() => calls.push("a"))
    onProjectSwitch(() => calls.push("b"))
    await createOpfsProject("One")
    await createOpfsProject("Two")
    expect(calls).toEqual(["a", "b", "a", "b"])
  })
})
