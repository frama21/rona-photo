/**
 * Background warm-up after an import (ADR-0028): a RAW is catalogued from its embedded JPEG so the first photos
 * show at once; here, one photo at a time and only while the app is idle, its PV2 linear source is built and cached
 * so the Library thumbnail settles onto the Develop look and Develop opens warm. Skipped on constrained devices,
 * paused while anything runs in the foreground, and superseded by the next import or a project switch.
 */

import { useAppStore } from "@/app/stores"
import { warmEditSource } from "./preview-loader.service"
import {
  WARMUP_IDLE_TIMEOUT_MS,
  WARMUP_BUSY_RETRY_MS
} from "@/shared/services/processing/constants/preview-loader.constant"

/** Latest run wins: a newer import (or `stopWarmup`) ends the previous loop. */
let generation = 0
/** Stops the decode of the run in progress when it is superseded. */
let current: AbortController | null = null

/**
 * Resolves in the next idle period of the main thread.
 * @returns A promise resolving when the browser is idle.
 */
function whenIdle(): Promise<void> {
  return new Promise(resolve => {
    if (typeof requestIdleCallback === "function")
      requestIdleCallback(() => resolve(), { timeout: WARMUP_IDLE_TIMEOUT_MS })
    else setTimeout(resolve, 50)
  })
}

/**
 * Whether the user is doing something the warm-up must not compete with: an operation runs (import, export,
 * enhancement) or Develop is open (its own decode shares the one LibRaw queue).
 * @returns True while the warm-up should wait.
 */
function foregroundBusy(): boolean {
  const s = useAppStore.getState()
  return s.status.operations.some(op => op.state === "running") || s.ui.view === "develop"
}

/**
 * Warms the given photos' linear caches in the background, one at a time.
 * @param ids - The photos, in the order to warm them.
 */
export function warmLinearCaches(ids: readonly string[]): void {
  const mine = ++generation
  current?.abort()
  const controller = new AbortController()
  current = controller
  void (async () => {
    const projectId = useAppStore.getState().catalog.projectId
    const todo = [...ids]
    const retried = new Set<string>()
    for (let i = 0; i < todo.length; i++) {
      const id = todo[i]
      await whenIdle()
      while (mine === generation && foregroundBusy()) await new Promise(r => setTimeout(r, WARMUP_BUSY_RETRY_MS))
      const catalog = useAppStore.getState().catalog
      if (mine !== generation || catalog.projectId !== projectId) return
      const image = catalog.images.find(x => x.id === id)
      if (!image || !image.isRaw || image.enhanced || image.unsupported || image.missing) continue
      const done = await warmEditSource(image, controller.signal).catch(() => false)
      // A decode stopped for a photo the user opened is tried once more at the end; a failing photo is not retried.
      if (!done && mine === generation && !retried.has(id)) {
        retried.add(id)
        todo.push(id)
      }
    }
  })()
}

/** Ends any running warm-up (a project closes or switches). */
export function stopWarmup(): void {
  generation++
  current?.abort()
  current = null
}
