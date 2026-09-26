export interface GestureHandlers {
  /** A live value (drag, key step or typing); coalesced to at most one call per animation frame. */
  onLive?: (value: number) => void
  /** Exactly once per gesture that changed the value; always the last live value. */
  onCommit?: (value: number) => void
  /** true when a gesture starts, false when it commits or is cancelled — a guaranteed pair. */
  onScrub?: (scrubbing: boolean) => void
}
