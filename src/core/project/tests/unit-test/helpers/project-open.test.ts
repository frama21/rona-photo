/** A database as it is loaded: what older builds did not write is filled in. */
import { describe, it, expect } from "bun:test"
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
    expect<unknown>(loaded.images[0].snapshots).toEqual([{ id: "s", settings: full }])
    expect<unknown>(loaded.images[0].history).toEqual([{ id: "h", settings: full }])
    expect([loaded.images[1].snapshots, loaded.images[1].history, loaded.thumbSigs]).toEqual([[], [], {}])
  })

  it("keeps a preset or canonical hex label and drops anything else to none", () => {
    const stored = ["red", "#14b8a6", "none", "#14B8A6", "#abc", "teal", undefined, 3]
    const loaded = toLoadedProject({
      id: "p",
      settings: { mode: "opfs" },
      images: stored.map((v, i) => ({ ...makeImageRecord(String(i)), colorLabel: v }))
    } as unknown as ProjectDB)
    expect(loaded.images.map(i => i.colorLabel)).toEqual([
      "red",
      "#14b8a6",
      "none",
      "none",
      "none",
      "none",
      "none",
      "none"
    ])
  })

  it("gives unedited photos the default settings without a copy of every nested part", () => {
    const photo = (id: string, editSettings: unknown) => ({ ...makeImageRecord(id), editSettings })
    const defaults = createDefaultEditSettings()
    const stored = [
      {},
      JSON.parse(JSON.stringify(defaults)),
      { ...defaults, exposure: "0" },
      { crop: { enabled: true } },
      { cameraProfile: { match: { matrix: "broken" } } }
    ]
    const loaded = toLoadedProject({
      id: "p",
      settings: { mode: "opfs" },
      images: stored.map((v, i) => photo(String(i), v))
    } as unknown as ProjectDB)
    const [a, b, coerced, edited, matched] = loaded.images.map(i => i.editSettings)
    expect([a, b, coerced, matched]).toEqual([defaults, defaults, defaults, defaults])
    expect(Object.keys(a)).toEqual(Object.keys(defaults))
    // A settings object of its own per photo, the untouched parts shared and frozen.
    expect(a).not.toBe(b)
    expect(a.hsl).toBe(b.hsl)
    expect(Object.isFrozen(a.hsl.red)).toBe(true)
    expect(edited.crop.enabled).toBe(true)
    expect(edited.hsl).not.toBe(a.hsl)
  })
})
