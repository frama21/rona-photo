export interface DiagnosticsBundle {
  appVersion: string
  appCommit: string
  userAgent: string
  platform: string
  gpuBackendPreference: string
  webgpuSupported: boolean
  /** WebGL renderer string; `softwareGL` marks a CPU rasteriser, whose timings must not be read as hardware numbers. */
  gpuRenderer: string
  softwareGL: boolean
  hardwareConcurrency: number | null
  /** Approximate GB of RAM (Chromium only). */
  deviceMemoryGB: number | null
  crossOriginIsolated: boolean
  storage: { usageMB: number | null; quotaMB: number | null; persisted: boolean | null }
  locale: string
  /**
   * Preference names that differ from the shipped default (e.g. "singleKeyShortcuts", "gpuBackend") — no values that
   * could be free text (shortcut bindings, open panels) are listed, only which ones changed.
   */
  nonDefaultPreferences: string[]
  /** Most recent first, sanitised (§ sanitiseForDiagnostics). */
  recentErrors: string[]
  /** Per-photo export phase traces, one line each, sanitised; photos are identified by batch position only. */
  exportTraces: string[]
  /** Import stage timings this session (decode, thumbnails, original copy…): count, mean and slowest, no file names. */
  importTimings: string[]
}
