import type { HexColor } from "@/core/entities/label-color"

export interface ColorPickerProps {
  /** The picker's name for screen readers (the group's `aria-label`), e.g. "Label color". */
  label: string
  /** The current colour, canonical `#rrggbb`. The first value read is the "start colour" (left half of the preview chip). */
  value: HexColor
  /** Live while dragging or typing (a preview). Never save from here. */
  onChange?: (hex: HexColor) => void
  /** Once per action: pointer released, Enter, an eyedropper result, a click on the start colour, or blur after the keyboard. Save from here. */
  onCommit: (hex: HexColor) => void
  /** Escape. The owner closes and drops what was not committed; a committed colour stays. */
  onCancel?: () => void
}

/** The browser's `EyeDropper` (not in the DOM typings yet). */
export type EyeDropperCtor = new () => { open(): Promise<{ sRGBHex: string }> }

/** What a key does to a 2D or 1D slider: a new value, or a commit (Enter). */
export type SliderKey<T> = { next: T } | "commit"
