/** A database as it is loaded: what older builds did not write is filled in. */
import { describe, it, expect } from "vitest"
import { toLoadedProject } from "../../../helpers/project-open.helpers"
import { createDefaultEditSettings } from "@/core/entities/edit-settings"
import type { ProjectDB } from "@/core/entities/project-db"
import { makeImageRecord } from "../../../../../test/factories"

describe("toLoadedProject", () => {
  it("completes the settings of snapshots and history steps, and takes missing lists as empty", () => {
    const old = { exposure: 1 }
    const image = {
      ...makeImageRecord("a"),
      editSettings: old,
      snapshots: [{ id: "s", settings: old }],
      history: [{ id: "h", settings: old }]
    }
    const bare = { ...makeImageRecord("b"), snapshots: undefined, history: undefined }
    const loaded = toLoadedProject({
      id: "p",
      settings: { mode: "opfs" },
      images: [image, bare]
    } as unknown as ProjectDB)
    const full = { ...createDefaultEditSettings(), exposure: 1 }
    expect(loaded.images[0].editSettings).toEqual(full)
    expect(loaded.images[0].snapshots).toEqual([{ id: "s", settings: full }])
    expect(loaded.images[0].history).toEqual([{ id: "h", settings: full }])
    expect([loaded.images[1].snapshots, loaded.images[1].history, loaded.thumbSigs]).toEqual([[], [], {}])
  })
})
