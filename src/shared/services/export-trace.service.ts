import { MAX_EXPORT_TRACES, UNFINISHED_EXPORT_KEY } from "@/shared/constants"
import type { ExportPhaseEvent, ExportTrace, UnfinishedExportMarker } from "@/core/export"

let traces: ExportTrace[] = []

/**
 * Starts the trace of one photo's export; older traces beyond the cap are dropped.
 * @param init - Job id, batch position, size and format (no file names).
 * @returns The live trace, to pass to {@link recordExportPhase} and {@link finishExportTrace}.
 */
export function startExportTrace(init: Omit<ExportTrace, "events" | "outcome">): ExportTrace {
  const trace: ExportTrace = { ...init, events: [], outcome: "running" }
  traces = [trace, ...traces].slice(0, MAX_EXPORT_TRACES)
  return trace
}

/**
 * Appends a phase event to a trace and updates the crash marker with it.
 * @param trace - The trace to extend.
 * @param event - The phase that just ended.
 */
export function recordExportPhase(trace: ExportTrace, event: ExportPhaseEvent): void {
  trace.events.push(event)
  const marker = readUnfinishedExport()
  if (marker?.jobId === trace.jobId) writeMarker({ ...marker, lastPhase: event.phase, index: trace.index })
}

/**
 * Closes a trace with its outcome.
 * @param trace - The trace.
 * @param outcome - How the photo ended.
 */
export function finishExportTrace(trace: ExportTrace, outcome: ExportTrace["outcome"]): void {
  trace.outcome = outcome
}

/**
 * The recorded traces, newest first.
 * @returns The traces.
 */
export function recentExportTraces(): readonly ExportTrace[] {
  return traces
}

/** Test-only reset. */
export function clearExportTraces(): void {
  traces = []
}

/**
 * Writes the crash marker, tolerating blocked storage.
 * @param marker - The marker, or null to remove it.
 */
function writeMarker(marker: UnfinishedExportMarker | null): void {
  try {
    if (marker) sessionStorage.setItem(UNFINISHED_EXPORT_KEY, JSON.stringify(marker))
    else sessionStorage.removeItem(UNFINISHED_EXPORT_KEY)
  } catch {
    // Storage blocked: only the after-crash notice is lost.
  }
}

/**
 * Marks a batch as running, so a reload after a crash can tell the user.
 * @param jobId - The batch id.
 * @param total - How many photos it has.
 */
export function markExportRunning(jobId: string, total: number): void {
  writeMarker({ jobId, total, index: 0, lastPhase: null })
}

/** Clears the running marker once a batch ends normally. */
export function clearExportRunning(): void {
  writeMarker(null)
}

/**
 * The marker a crashed batch left behind, if any.
 * @returns The marker, or null.
 */
export function readUnfinishedExport(): UnfinishedExportMarker | null {
  try {
    const raw = sessionStorage.getItem(UNFINISHED_EXPORT_KEY)
    return raw ? (JSON.parse(raw) as UnfinishedExportMarker) : null
  } catch {
    return null
  }
}

/**
 * Plain-text lines for Copy diagnostics (no file names: photos are identified by batch position).
 * @param list - The traces, newest first.
 * @returns One line per phase, grouped per photo.
 */
export function formatExportTraces(list: readonly ExportTrace[]): string[] {
  const lines: string[] = []
  for (const t of list) {
    lines.push(
      `  - job ${t.jobId.slice(0, 8)} #${t.index} ${t.format} ${t.megapixels.toFixed(1)} MP: ${t.outcome}`
    )
    for (const e of t.events) lines.push(formatTraceEvent(e))
  }
  return lines
}

/**
 * One phase of a photo's trace as a diagnostics line.
 * @param e - The phase event.
 * @returns The line, without trailing spaces.
 */
function formatTraceEvent(e: ExportTrace["events"][number]): string {
  const band = e.band ? ` ${e.band.n}/${e.band.of}` : ""
  const mb = e.liveBytes != null ? ` ${Math.round(e.liveBytes / 1048576)} MB` : ""
  const extra = [
    e.backend,
    e.tileSize ? `tile ${e.tileSize}` : "",
    e.warning ? `warning ${e.warning}` : "",
    e.error ? `error ${e.error}` : ""
  ]
    .filter(Boolean)
    .join(" ")
  return `      ${e.phase}${band} +${Math.round(e.at)}ms ${Math.round(e.durationMs)}ms${mb} ${extra}`.trimEnd()
}
