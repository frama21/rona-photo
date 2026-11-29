import { describe, it, expect, vi, beforeEach } from "vitest"

vi.mock("@/core/storage/services/storage.service", () => ({
  storage: {
    opfsProjectDir: async () => null,
    writeProjectDB: vi.fn(async () => undefined),
    releaseUrls: vi.fn(),
    kv: { get: vi.fn(async () => []), set: vi.fn(async () => undefined) }
  }
}))

describe("onProjectSwitch (renderers are disposed without catalog importing rendering)", () => {
  beforeEach(() => vi.resetModules())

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
