/** What changed between two renders of the virtualised grid's visible cells (ids by position in the list). */
export interface GridChange {
  /** Still shown, in a different place (a sort or filter reordered the list). */
  moved: { id: string; from: number; to: number }[]
  /** Newly shown where another photo was, not scrolled into view. */
  entering: { id: string; to: number }[]
  /** Shown before and gone from the list (filtered out or removed), not merely scrolled away. */
  leaving: { id: string; from: number }[]
}
