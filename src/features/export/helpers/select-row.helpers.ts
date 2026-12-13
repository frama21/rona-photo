import type { MessageKey } from "@/shared/i18n/index"

/**
 * `{ jpeg: "export.key" }` + `t` → options in the active language.
 * @param labels - Message key per value.
 * @param t - The translate function.
 * @returns The select options.
 */
export function translatedOptions<T extends string>(
  labels: Record<T, MessageKey>,
  t: (key: MessageKey) => string
): Array<{ value: T; label: string }> {
  return (Object.keys(labels) as T[]).map(value => ({ value, label: t(labels[value]) }))
}

/**
 * `{ jpeg: "JPEG" }` → `[{ value: "jpeg", label: "JPEG" }]`
 * @param labels - Label per value.
 * @returns The select options.
 */
export function optionsOf<T extends string>(labels: Record<T, string>): Array<{ value: T; label: string }> {
  return (Object.keys(labels) as T[]).map(value => ({ value, label: labels[value] }))
}
