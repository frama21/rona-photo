export interface LegendItem {
  /** Keys pressed together, in order (`["Shift", "1"]`); "Mod" is Ctrl, or ⌘ on a Mac. */
  keys: readonly string[]
  /** End of a range: `["Shift", "1"]` to `["5"]` reads "Shift + 1 – 5". */
  to?: readonly string[]
  /** Another key for the same action ("P or X"). */
  or?: readonly string[]
  /** i18n key of what the shortcut does. */
  labelKey: string
}
