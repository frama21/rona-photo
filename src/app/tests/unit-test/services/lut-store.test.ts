/** LUT files are per project: the same name in two projects can hold different looks. */
import { beforeEach, describe, expect, it } from "bun:test"
import { mockModule } from "@/test/mock-module"

const cube = (v: number) => `LUT_3D_SIZE 2\n${Array.from({ length: 8 }, () => `${v} ${v} ${v}`).join("\n")}\n`
await mockModule("@/core/storage/services/storage.service", () => ({
  storage: { readAsset: async (project: string) => new Blob([cube(project === "p1" ? 0.25 : 0.75)]) }
}))
import { useAppStore } from "@/app/stores"
import { createDefaultEditSettings } from "@/core/entities/edit-settings"
import { getLutForSettings } from "@/shared/services/processing"

const settings = {
  ...createDefaultEditSettings(),
  lut: { enabled: true, fileName: "Film.cube", intensity: 100 }
} as never
const openProject = (id: string) => useAppStore.setState(s => void (s.catalog.projectId = id))

beforeEach(() => useAppStore.setState(useAppStore.getInitialState(), true))

describe("project LUTs", () => {
  it("a LUT of the same name in another project is not mixed up", async () => {
    openProject("p1")
    expect((await getLutForSettings(settings))!.data[0]).toBe(64)
    openProject("p2")
    expect((await getLutForSettings(settings))!.data[0]).toBe(191)
  })

  it("an export reads the LUT of the project it was started in", async () => {
    openProject("p2")
    expect((await getLutForSettings(settings, "p1"))!.data[0]).toBe(64)
  })
})
