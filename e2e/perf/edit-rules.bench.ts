/**
 * Cost of the edit rules on a photo with a full history (ADR-0058): apply a preset, commit an edit, undo, through the
 * store actions the UI calls, so the same file measures the code before and after the rules move into `core/edit`.
 *   COMPARE_OUT=/path/edit-rules.jsonl COMPARE_LABEL=before pnpm exec vitest bench --run e2e/perf/edit-rules.bench.ts
 */
import { appendFileSync } from "node:fs"
import { beforeAll, expect, test } from "vitest"
import { resetStore } from "@/test/store-test-utils"
import { useEditorStore } from "@/features/develop/stores"
import { BUILT_IN_PRESETS } from "@/shared/entities/preset"

const HISTORY = 200
const OUT = process.env.COMPARE_OUT
const editor = () => useEditorStore.getState()

beforeAll(() => {
  const app = resetStore(Array.from({ length: 1000 }, (_, i) => `photo-${i}`))
  editor().openInEditor("photo-500")
  for (let i = 0; i < HISTORY; i++) {
    editor().setAdjustment("exposure", (i % 50) / 10)
    editor().commitHistory("Exposure")
  }
  expect(app.getState().catalog.images.find(i => i.id === "photo-500")?.history.length).toBe(HISTORY)
})

test(`photo with ${HISTORY} history entries in a project of 1,000`, { timeout: 60_000 }, async ({ bench }) => {
  const result = await bench.compare(
    bench("applyPresetUs", () => editor().applyPresetToCurrent(BUILT_IN_PRESETS[0].id)),
    bench("commitUs", () => {
      editor().setAdjustment("contrast", Math.round(Math.random() * 100))
      editor().commitHistory("Contrast")
    }),
    bench("undoUs", () => {
      editor().undo()
      editor().redo()
    })
  )
  const medians = Object.fromEntries(
    (["applyPresetUs", "commitUs", "undoUs"] as const).map(name => [name, result.get(name).latency.p50 * 1000])
  )
  if (OUT) appendFileSync(OUT, `${JSON.stringify({ label: process.env.COMPARE_LABEL, ...medians })}\n`)
})
