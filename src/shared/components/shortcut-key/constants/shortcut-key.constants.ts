export const IS_MAC = typeof navigator !== "undefined" && /mac|iphone|ipad/i.test(navigator.userAgent)

const MAC_MODIFIERS = { ctrlOrCmd: "⌘", alt: "⌥", shift: "⇧" } as const
const OTHER_MODIFIERS = { ctrlOrCmd: "Ctrl", alt: "Alt", shift: "Shift" } as const

/** How each modifier reads in a tooltip on this platform. */
export const MODIFIER_LABELS = IS_MAC ? MAC_MODIFIERS : OTHER_MODIFIERS
