export interface DiagnosticsBundle {
  appVersion: string
  appCommit: string
  userAgent: string
  platform: string
  gpuBackendPreference: string
  webgpuSupported: boolean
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
}
