import { formatSigned } from "@/shared/helpers/format.helpers"

/**
 * The straighten angle for display, e.g. "+1.5°".
 * @param angle - The angle in degrees.
 * @param locale - The display locale.
 * @returns The formatted angle.
 */
export function formatAngle(angle: number, locale: string): string {
  return `${formatSigned(angle, 1, locale)}°`
}
