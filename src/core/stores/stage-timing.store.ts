import type { StageProbe } from "@/core/types"

/** The most recent stage timings of this session, without file names (Diagnostics shows their summary). */
export const recent: { stage: string; ms: number }[] = []

/** A dev build puts its profiler here; production leaves it empty (ADR-0058). */
export const timing: { dev?: StageProbe } = {}
