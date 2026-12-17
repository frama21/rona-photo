import type { LegendItem } from "../types"

/** At most 6 per screen (design system: ShortcutHelp). Keys are the defaults; remaps live in Settings. */
export const LEGEND_ITEMS = {
  library: [
    { keys: ["Shift", "1"], to: ["5"], labelKey: "common.shortcut-legend.rate" },
    { keys: ["P"], or: ["X"], labelKey: "common.shortcut-legend.flag" },
    { keys: ["E"], labelKey: "common.shortcut-legend.loupe" },
    { keys: ["D"], labelKey: "common.shortcut-legend.develop" },
    { keys: ["F"], labelKey: "common.shortcut-legend.fullscreen" }
  ],
  develop: [
    { keys: ["R"], labelKey: "common.shortcut-legend.crop" },
    { keys: ["\\"], labelKey: "common.shortcut-legend.before-after" },
    { keys: ["0"], labelKey: "common.shortcut-legend.fit" },
    { keys: ["←"], or: ["→"], labelKey: "common.shortcut-legend.photos" },
    { keys: ["G"], labelKey: "common.shortcut-legend.grid" }
  ]
} as const satisfies Record<string, readonly LegendItem[]>

export const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform)

/** What the "Mod" key reads as on this platform. */
export const MOD_LABEL = IS_MAC ? "⌘" : "Ctrl"
