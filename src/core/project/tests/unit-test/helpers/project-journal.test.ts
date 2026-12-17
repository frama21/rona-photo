/** The journal rules of core/project: what one edit changed, and how a journal goes back onto a database (ADR-0058). */
import { describe, it, expect } from "bun:test"
import { makeImageRecord } from "../../../../../test/factories"
import { applyReplay, planReplay } from "../../../helpers/replay-edits.helpers"
import { diffEdits } from "../../../helpers/edit-change.helpers"
import { persistedProjectChanged } from "../../../helpers/project-changed.helpers"
import { buildProjectDB } from "../../../../entities/project-db/helpers/build.helpers"
import type { ProjectState } from "../../../types/edit-change.types"

const state = (): ProjectState => ({
  projectId: "p1",
  projectName: "Trip",
  projectCreatedAt: "c",
  projectSettings: { mode: "opfs", previewResolution: 1920, writeSidecars: false },
  images: [makeImageRecord("a"), makeImageRecord("b")],
  collections: [],
  smartCollections: [],
  presets: [],
  exportPresets: [],
  keywordSets: [],
  luts: [],
  thumbSigs: {}
})

describe("project journal rules", () => {
  it("replays a rating and a rename made after the last save", () => {
    const was = state()
    const now = {
      ...was,
      projectName: "Trip 2",
      images: [{ ...was.images[0], rating: 4 as const }, was.images[1]]
    }
    expect(persistedProjectChanged(now, was)).toBe(true)
    const { change } = diffEdits(was, now, false)
    const db = buildProjectDB(was, "t")!
    const { apply, lost } = planReplay(db, [change!])
    applyReplay(db, apply)
    expect([db.name, db.images[0].rating, db.images[1].rating, lost]).toEqual(["Trip 2", 4, 0, null])
  })

  it("keeps a newer value on disk and reports the edit as lost", () => {
    const was = state()
    const { change } = diffEdits(was, { ...was, images: [{ ...was.images[0], rating: 4 }, was.images[1]] }, false)
    const db = buildProjectDB(was, "t")!
    db.images = [{ ...db.images[0], rating: 2 }, db.images[1]]
    const { apply, lost } = planReplay(db, [change!])
    applyReplay(db, apply)
    expect(db.images[0].rating).toBe(2)
    expect(lost?.photos.get("a")).toEqual({ rating: 4 })
  })

  it("replays photos added after the save, and not one removed again", () => {
    const was = state()
    const added = [makeImageRecord("c"), makeImageRecord("d")]
    const more = { ...was, images: [...was.images, ...added] }
    const fewer = { ...more, images: more.images.filter(i => i.id !== "d") }
    const changes = [diffEdits(was, more, false).change!, diffEdits(more, fewer, false).change!]
    const db = buildProjectDB(was, "t")!
    applyReplay(db, planReplay(db, changes).apply)
    expect(db.images.map(i => i.id)).toEqual(["a", "b", "c"])
  })

  it("ignores opening another project and fields that never reach disk", () => {
    const was = state()
    expect(persistedProjectChanged({ ...was, projectId: "p2", images: [] }, was)).toBe(false)
    expect(persistedProjectChanged({ ...was }, was)).toBe(false)
  })
})
