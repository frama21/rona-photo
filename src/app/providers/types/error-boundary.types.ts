export interface State {
  hasError: boolean
  error: Error | null
}

export interface Props {
  children: React.ReactNode
  /**
   * Replaces the whole-screen recovery page with this (a part of the app failed, not the app): the toast still
   * reports it, and the rest keeps working.
   */
  fallback?: React.ReactNode
}
