import type { ColorLabel } from "@/core/entities/image-record"
import { isHexColor } from "@/core/entities/label-color"
import type { t as Translate } from "@/shared/i18n"

/**
 * The CSS colour of a real label: the token of a preset, or the hex itself (only a validated hex is ever painted).
 * @param label - A preset or a hex label.
 * @returns A value for `background` or `color`.
 */
export function labelCss(label: Exclude<ColorLabel, "none">): string {
  return isHexColor(label) ? label : `var(--label-${label})`
}

/**
 * The name of a real label for people and screen readers: the translated name of a preset, or the hex of a custom
 * colour.
 * @param label - A preset or a hex label.
 * @param t - The translate function.
 * @returns The name.
 */
export function labelName(label: Exclude<ColorLabel, "none">, t: typeof Translate): string {
  return isHexColor(label) ? label : t(`metadata.color-label.${label}`)
}
