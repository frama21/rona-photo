import type { ReactNode } from "react"

export interface MobileSheetProps {
  open: boolean
  /** Accessible name of the panel region. */
  label: string
  children: ReactNode
  /** Changes whenever the visible panel changes, so the sheet scrolls back to the top. */
  scrollKey?: string
  /** Steps aside without unmounting (e.g. while drawing Guided Upright lines), so it returns exactly as it was. */
  hidden?: boolean
  /** Closes the panel: the handle and Escape (the tabs and tools toggle it too). */
  onClose: () => void
  /** Back to the grid of Edit tools; shown at the left of the head while one tool is open. */
  onBack?: () => void
}
