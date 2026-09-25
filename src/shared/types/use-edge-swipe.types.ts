export interface EdgeSwipeOptions {
  /** Activation zone width from the left edge, in px (default 16). */
  edgeWidth?: number
  /** Rightward travel required to trigger, in px (default 50). */
  minDistance?: number
  /** Set false to detach all listeners (default true). */
  enabled?: boolean
}
