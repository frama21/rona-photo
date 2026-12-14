import type { ReactNode } from "react"

/** The icon and loading props Input, NumberField and Select share (design system: Input, "Ikon dan loading"). */
export interface FieldAddonProps {
  /** Outside the box, before the field: a stand-alone marker, never a button. */
  prependIcon?: ReactNode
  /** Outside the box, after the field. */
  appendIcon?: ReactNode
  /** Inside the box, left of the text (a magnifier on a search field). */
  prependInnerIcon?: ReactNode
  /** Inside the box, right of the text; replaced by the spinner while `loading`. */
  appendInnerIcon?: ReactNode
  /** A process is running (searching): a 16 px spinner on the inner right and `aria-busy`. Typing stays possible. */
  loading?: boolean
}

/** Same names as Button's size: small is the dense work-panel field (32 px), regular is for dialogs, Settings and the Launcher (40 px). */
export type FieldSize = "small" | "regular"
