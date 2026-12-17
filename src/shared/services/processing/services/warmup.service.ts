/**
 * Background warm-up after an import (ADR-0028): a RAW is catalogued from its embedded JPEG so the first photos
 * show at once; here, one photo at a time and only while the app is idle, its PV2 linear source is built and cached
 * so the Library thumbnail settles onto the Develop look and Develop opens warm. Skipped on constrained devices,
 * paused while anything runs in the foreground, and superseded by the next import or a project switch.
 */

import { useAppStore } from "@/app/stores"
import type { ImageRecord } from "@/core/entities/image-record"
import { t } from "@/shared/i18n"
import { registerOperationCancel, unregisterOperationCancel } from "@/shared/services/operation-cancel.service"
import { warmEditSource } from "./preview-loader.service"
import "./thumbnail.service" // registers the thumbnail port the warm-up renders through
import { WARMUP_BUSY_RETRY_MS, WARMUP_IDLE_TIMEOUT_MS } from "@/shared/services/processing/constants"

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
 * enhancement), Develop is open (its own decode shares the one LibRaw queue) or the tab is hidden (nobody is waiting
 * for it, and a background tab only burns battery).
 * @returns True while the warm-up should wait.
 */
function foregroundBusy(): boolean {
  const s = useAppStore.getState()
  return (
    s.status.operations.some(op => op.state === "running" && !op.background) ||
    s.ui.view === "develop" ||
    document.visibilityState === "hidden"
  )
}

/**
 * Waits while the foreground is busy, saying so once at the start; ends early when the run is superseded.
 * @param mine - The generation of the run that waits.
 * @param onWait - Called once when the wait begins.
 */
async function waitForForeground(mine: number, onWait: () => void): Promise<void> {
  if (mine === generation && foregroundBusy()) onWait()
  while (mine === generation && foregroundBusy()) await new Promise(r => setTimeout(r, WARMUP_BUSY_RETRY_MS))
}

/**
 * Builds one photo's linear cache; only a RAW still waiting for it is decoded.
 * @param image - The photo, if it is still in the catalog.
 * @param signal - Stops the decode when the run is superseded.
 * @returns False when the decode was stopped or failed; true when done or nothing was to do.
 */
async function warmPhoto(image: ImageRecord | undefined, signal: AbortSignal): Promise<boolean> {
  if (!image?.isRaw || image.enhanced || image.unsupported || image.missing) return true
  return warmEditSource(image, signal).catch(() => false)
}

/**
 * Warms the given photos' linear caches in the background, one at a time. When `opId` names a running operation (the
 * import or rebuild that led here) its last step is this warm-up: the operation shows how many photos are prepared, says
 * why it waits while you work in Develop or another job runs, can be cancelled, and is completed when the run ends.
 * @param ids - The photos, in the order to warm them.
 * @param opId - The status-bar operation to report to, if any.
 */
export function warmLinearCaches(ids: readonly string[], opId?: string): void {
  const mine = ++generation
  current?.abort()
  const controller = new AbortController()
  current = controller
  const total = ids.length
  /**
   * The status slice.
   * @returns The slice.
   */
  const status = () => useAppStore.getState().status
  if (opId) {
    registerOperationCancel(opId, () => {
      if (mine === generation) stopWarmup()
    })
    status().patchOperation(opId, {
      progress: 0,
      label: t("import.import-dialog.prepare-progress", { done: 0, total }),
      detail: t("import.import-dialog.prepare-detail"),
      background: true,
      cancellable: true
    })
  }
  /**
   * Reports how far the run is.
   * @param done - Photos finished so far.
   * @param waiting - Whether the run is paused behind other work.
   */
  const report = (done: number, waiting: boolean) => {
    if (!opId || mine !== generation) return
    status().updateOperation(
      opId,
      Math.round((done / Math.max(1, total)) * 100),
      t("import.import-dialog.prepare-progress", { done, total }),
      waiting ? t("import.import-dialog.prepare-paused") : t("import.import-dialog.prepare-detail")
    )
  }
  void (async () => {
    const projectId = useAppStore.getState().catalog.projectId
    const todo = [...ids]
    const retried = new Set<string>()
    let finished = 0
    try {
      // `todo` grows while it is walked: a photo retried at the end is appended.
      for (const id of todo) {
        await whenIdle()
        await waitForForeground(mine, () => report(finished, true))
        const catalog = useAppStore.getState().catalog
        if (mine !== generation || catalog.projectId !== projectId) return
        report(finished, false)
        const done = await warmPhoto(
          catalog.images.find(x => x.id === id),
          controller.signal
        )
        // A decode stopped for a photo the user opened is tried once more at the end; a failing photo is not retried.
        if (!done && mine === generation && !retried.has(id)) {
          retried.add(id)
          todo.push(id)
        } else {
          finished++
          report(finished, false)
        }
      }
    } finally {
      if (opId) {
        unregisterOperationCancel(opId)
        status().completeOperation(opId)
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
