import type { LegendItem } from "../types/shortcut-legend.types"

/** At most 6 per screen (design system: ShortcutHelp). Keys are the defaults; remaps live in Settings. */
export const LEGEND_ITEMS = {
  library: [
    { keys: ["⇧", "1", "5"], labelKey: "common.shortcut-legend.rate" },
    { keys: ["P", "X"], labelKey: "common.shortcut-legend.flag" },
    { keys: ["E"], labelKey: "common.shortcut-legend.loupe" },
    { keys: ["D"], labelKey: "common.shortcut-legend.develop" },
    { keys: ["F"], labelKey: "common.shortcut-legend.fullscreen" }
  ],
  develop: [
    { keys: ["R"], labelKey: "common.shortcut-legend.crop" },
    { keys: ["\\"], labelKey: "common.shortcut-legend.before-after" },
    { keys: ["0"], labelKey: "common.shortcut-legend.fit" },
    { keys: ["←", "→"], labelKey: "common.shortcut-legend.photos" },
    { keys: ["G"], labelKey: "common.shortcut-legend.grid" }
  ]
} as const satisfies Record<string, readonly LegendItem[]>
