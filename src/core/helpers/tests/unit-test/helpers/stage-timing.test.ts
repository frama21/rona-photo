import { describe, expect, it } from "bun:test"
import { markImport, stageTimingSummary, timedStage } from "../../../stage-timing.helpers"
import { timing } from "../../../../stores/stage-timing.store"

describe("stage timings", () => {
  it("hands each sample and mark to the probe the app set, and needs none", async () => {
    const seen: string[] = []
    timing.dev = { sample: s => seen.push(`${s.file}:${s.stage}`), mark: name => seen.push(name) }
    await timedStage("a.cr2", "unit-probe", () => 1)
    markImport("first-batch")
    delete timing.dev
    await timedStage("a.cr2", "unit-probe", () => 1)
    markImport("later")
    expect(seen).toEqual(["a.cr2:unit-probe", "first-batch"])
  })

  it("summarise per stage, never name the file, and skip markers that carry a value in their name", async () => {
    await timedStage("holiday-private.cr2", "unit-decode", () => 1)
    await timedStage("holiday-private.cr2", "unit-decode", () => 2)
    await timedStage("holiday-private.cr2", "bitmap:5184x3456", () => 0)
    await timedStage("holiday-private.cr2", "raw:thumb=jpeg/5184x3456", () => 0)
    const lines = stageTimingSummary()
    expect(lines.some(l => /^unit-decode: 2× mean \d+ ms, max \d+ ms$/.test(l))).toBe(true)
    expect(lines.join("\n")).not.toMatch(/holiday|private|bitmap|thumb=/)
  })

  it("returns what the work returns and rethrows its error", async () => {
    await expect(timedStage("a.cr2", "unit-ok", () => 7)).resolves.toBe(7)
    await expect(
      timedStage("a.cr2", "unit-fail", () => {
        throw new Error("boom")
      })
    ).rejects.toThrow("boom")
  })
})
