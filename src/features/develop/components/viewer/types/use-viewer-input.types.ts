export interface ViewerInput {
  spaceDown: boolean
  /** View-only rotation from a two-finger twist (never an edit) and whether it is easing back to 0. */
  viewRotation: number
  rotateEaseBack: boolean
  /** Touch long-press quick-rating menu anchor, or null when closed. */
  quickMenu: { x: number; y: number } | null
  closeQuickMenu: () => void
  /** The visible alternative to the long-press: open the same menu from a button. */
  openQuickMenu: (anchor: { x: number; y: number }) => void
}
