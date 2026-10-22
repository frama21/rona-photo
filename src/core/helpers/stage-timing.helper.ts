import type { StageSample } from "@/core/types/stage-timing.types"

/** The most recent stage timings of this session, without file names (Diagnostics shows their summary). */
const recent: { stage: string; ms: number }[] = []
const RECENT_MAX = 600

/**
 * Runs `fn` and records how long it took, so an import can be profiled per stage on a real device (Help ▸ Copy
 * diagnostics). Dev builds also keep each sample, with its file, under `globalThis.__lumenImportPerf`. Worker-safe (no
 * `window`).
 * @param file - The file being imported.
 * @param stage - The stage's name.
 * @param fn - The work to time.
 * @returns What `fn` returns.
 */
export async function timedStage<T>(file: string, stage: string, fn: () => Promise<T> | T): Promise<T> {
  const t0 = performance.now()
  try {
    return await fn()
  } finally {
    const ms = Math.round((performance.now() - t0) * 10) / 10
    // A marker (a size, a thumbnail format) carries its value in the name and takes no time: not a stage.
    if (!/[:=]\d|thumb=/.test(stage)) {
      recent.push({ stage, ms })
      if (recent.length > RECENT_MAX) recent.shift()
    }
    if (import.meta.env.DEV) {
      const g = globalThis as unknown as { __lumenImportPerf?: StageSample[] }
      ;(g.__lumenImportPerf ??= []).push({ file, stage, ms })
    }
  }
}

/**
 * One line per stage timed this session: how many times, the mean and the slowest. No file names.
 * @returns The lines, slowest mean first.
 */
export function stageTimingSummary(): string[] {
  const by = new Map<string, number[]>()
  for (const { stage, ms } of recent) by.set(stage, [...(by.get(stage) ?? []), ms])
  return [...by.entries()]
    .map(([stage, v]) => ({
      stage,
      n: v.length,
      mean: v.reduce((a, b) => a + b, 0) / v.length,
      max: Math.max(...v)
    }))
    .sort((a, b) => b.mean - a.mean)
    .map(r => `${r.stage}: ${r.n}× mean ${Math.round(r.mean)} ms, max ${Math.round(r.max)} ms`)
}

/**
 * Marks a moment of the import (dev builds only), e.g. the first batch reaching the store.
 * @param name - The mark's name.
 */
export function markImport(name: string): void {
  if (import.meta.env.DEV) performance.mark(`import:${name}`)
}
