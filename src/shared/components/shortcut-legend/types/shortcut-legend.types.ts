export interface LegendItem {
  /** Keycaps; two keys read as a range ("1" to "5"). */
  keys: readonly string[]
  /** i18n key of what the shortcut does. */
  labelKey: string
}
