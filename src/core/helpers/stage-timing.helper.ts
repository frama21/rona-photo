import type { StageSample } from "@/core/types/stage-timing.types"

/**
 * Runs `fn` and, in dev builds only, records how long it took under `globalThis.__lumenImportPerf` so an import can
 * be profiled per stage. Production builds skip the timer entirely. Worker-safe (no `window`).
 * @param file - The file being imported.
 * @param stage - The stage's name.
 * @param fn - The work to time.
 * @returns What `fn` returns.
 */
export async function timedStage<T>(file: string, stage: string, fn: () => Promise<T> | T): Promise<T> {
  if (!import.meta.env.DEV) return fn()
  const t0 = performance.now()
  try {
    return await fn()
  } finally {
    const g = globalThis as unknown as { __lumenImportPerf?: StageSample[] }
    ;(g.__lumenImportPerf ??= []).push({ file, stage, ms: Math.round((performance.now() - t0) * 10) / 10 })
  }
}

/**
 * Marks a moment of the import (dev builds only), e.g. the first batch reaching the store.
 * @param name - The mark's name.
 */
export function markImport(name: string): void {
  if (import.meta.env.DEV) performance.mark(`import:${name}`)
}
