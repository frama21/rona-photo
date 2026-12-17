/**
 * Edits, undo, photo switches, batches, saves and sudden tab deaths in seeded random orders, checked against a plain
 * model after every step: no finished edit is lost, no photo gets another one's edit, and the disk ends up with the
 * last version. A failure names its seed; `ORDER_SEED=<n>` runs that one alone.
 */
import { renderHook } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi, setSystemTime } from "bun:test"
import { advanceTimers } from "@/test/wait"
import { mockModule } from "@/test/mock-module"
import { unstubAllGlobals } from "@/test/globals"
import type { ImageRecord } from "@/core/entities/image-record"
import { makeImageRecord } from "../factories"
import { killTabs, newBrowser, openTab, saved, settle, type Browser } from "../fake-browser"

await mockModule("idb-keyval", () => import("../fake-idb"))

const IDS = ["a", "b", "c"]
const STEPS = 30
const ORDERS = 200
const only = Number(process.env.ORDER_SEED)

/** What one photo must look like. */
interface Model {
  exposure: number
  history: number[]
  index: number
  rating: number
}

/** The same numbers in a photo's record. */
const modelOf = (img: ImageRecord): Model => ({
  exposure: img.editSettings.exposure,
  history: img.history.map(h => h.settings.exposure),
  index: img.historyIndex,
  rating: img.rating
})
const byId = (images: ImageRecord[]) => Object.fromEntries(images.map(i => [i.id, modelOf(i)]))

/** Small seeded generator so a failure reproduces. */
function rng(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Opens a tab with Develop's editor listening, as the app has it. */
async function openApp() {
  const tab = await openTab()
  const { useEditorStore } = await import("@/features/develop/stores")
  const { useEditorEvents } = await import("@/features/develop/hooks/useEditorEvents")
  const { unmount } = renderHook(() => useEditorEvents())
  return { tab, unmount, editor: () => useEditorStore.getState() }
}

let browser: Browser
beforeEach(() => {
  vi.useFakeTimers()
  setSystemTime(new Date("2026-12-15T10:00:00Z"))
  browser = newBrowser()
})
afterEach(() => {
  vi.useRealTimers()
  unstubAllGlobals()
})

/** One random order. */
async function play(seed: number): Promise<void> {
  const random = rng(seed)
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]
  const log: string[] = []
  let app = await openApp()
  const projectId = await app.tab.catalog.createOpfsProject("Trip")
  app.tab.useAppStore.setState(s => void s.catalog.images.push(...IDS.map(id => makeImageRecord(id))))
  await saved()

  const model = byId(app.tab.cat().images)
  let next = 0
  /** A value no edit had before, inside the slider's range (opening a project clamps to it). */
  const fresh = () => (next = Math.round(next * 100 + 1) / 100)
  let open: string | null = null
  /** The slider being held: its photo, and that photo before the drag. */
  let drag: { id: string; before: Model } | null = null
  /** The last batch: its photos as they were and as it left them (undo skips the ones changed since). */
  let batch: { before: Record<string, Model>; untouched: Set<string> } | null = null

  const push = (m: Model, exposure: number) => {
    m.history = [...m.history.slice(0, m.index + 1), exposure]
    m.index = m.history.length - 1
    m.exposure = exposure
  }
  const touched = (id: string) => batch?.untouched.delete(id)

  const steps: Record<string, () => void | Promise<void>> = {
    switchPhoto: () => {
      open = pick(IDS)
      app.editor().openInEditor(open)
    },
    grab: () => {
      if (!open || drag) return
      drag = { id: open, before: structuredClone(model[open]) }
      app.editor().beginInteraction()
    },
    slide: () => {
      if (!drag) return
      model[drag.id].exposure = fresh()
      touched(drag.id)
      app.editor().setAdjustment("exposure", next)
    },
    release: () => {
      if (!drag) return
      app.editor().setAdjustment("exposure", fresh())
      app.editor().commitHistory("Exposure")
      app.editor().endInteraction()
      push(model[drag.id], next)
      touched(drag.id)
      drag = null
    },
    undo: () => {
      if (!open || drag) return
      const m = model[open]
      if (m.index < 0) return
      app.editor().undo()
      m.index--
      m.exposure = m.index < 0 ? 0 : m.history[m.index]
      touched(open)
    },
    redo: () => {
      if (!open || drag) return
      const m = model[open]
      if (m.index >= m.history.length - 1) return
      app.editor().redo()
      m.exposure = m.history[++m.index]
      touched(open)
    },
    rate: () => {
      const id = pick(IDS)
      const rating = pick([0, 1, 2, 3, 4, 5] as const)
      app.tab.cat().setRating([id], rating)
      model[id].rating = rating
    },
    batch: () => {
      if (drag) return // the app is busy then
      const ids = IDS.filter(() => random() < 0.6)
      if (ids.length === 0) return
      const value = fresh()
      batch = {
        before: Object.fromEntries(ids.map(id => [id, structuredClone(model[id])])),
        untouched: new Set(ids)
      }
      app.tab.cat().editBatch(ids, "Batch", img => ({ settings: { ...img.editSettings, exposure: value } }))
      for (const id of ids) push(model[id], value)
    },
    undoBatch: () => {
      if (drag) return
      const { undone } = app.tab.cat().undoLastBatch()
      expect(undone).toBe(batch?.untouched.size ?? 0)
      for (const id of batch?.untouched ?? []) model[id] = { ...batch!.before[id], rating: model[id].rating }
      batch = null
    },
    wait: async () => void (await advanceTimers(Math.floor(random() * 1500))),
    save: () => saved(),
    die: async () => {
      await settle()
      app.unmount()
      killTabs(browser, app.tab)
      app = await openApp()
      expect(await app.tab.catalog.openProject(projectId)).toBe(true)
      if (drag) {
        // Letting go is what finishes an edit. A save may have caught the slider on its way; nothing else may differ.
        const now = modelOf(app.tab.cat().images.find(i => i.id === drag!.id)!)
        expect(now.exposure === drag.before.exposure || now.exposure <= next).toBe(true)
        expect(now.exposure).toBeGreaterThanOrEqual(0)
        model[drag.id].exposure = now.exposure
      }
      open = drag = batch = null
    }
  }
  const names = Object.keys(steps)
  // Edits are what there is to lose, so they come up more often than the rest.
  const deck = [...names, "switchPhoto", "grab", "grab", "slide", "release", "release", "release", "undo", "wait"]

  for (let i = 0; i < STEPS; i++) {
    const name = pick(deck)
    log.push(name)
    await steps[name]()
    await advanceTimers(1) // no two steps in the same millisecond
    expect(byId(app.tab.cat().images), `seed ${seed}: ${log.join(" ")}`).toEqual(model)
  }
  await saved()
  const disk = JSON.parse((await browser.opfs.dirs.get(projectId)!.text("project-db.json"))!) as {
    images: ImageRecord[]
  }
  expect(byId(disk.images), `seed ${seed}, on disk: ${log.join(" ")}`).toEqual(model)
  app.unmount()
  killTabs(browser, app.tab)
}

const seeds = only ? [only] : Array.from({ length: ORDERS }, (_, i) => i + 1)
it.each(seeds)("order %i keeps every finished edit on its own photo", play, 30_000)
