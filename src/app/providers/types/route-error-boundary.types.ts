export interface RouteBoundaryProps {
  children: React.ReactNode
  /** Changes when the user navigates; a boundary showing its error state tries the screen again then. */
  resetKey: string
}

export interface RouteBoundaryState {
  error: Error | null
}
