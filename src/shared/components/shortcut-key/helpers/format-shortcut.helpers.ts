import type { ShortcutDef } from "@/app/config/shortcuts.config"
import { IS_MAC } from "../constants/shortcut-key.constants"

/**
 * The text for one key: arrows as symbols, Space spelled out, a single character upper-cased.
 * @param key - The KeyboardEvent key.
 * @returns The label.
 */
function keyName(key: string): string {
  if (key === "ArrowLeft") return "←"
  if (key === "ArrowRight") return "→"
  if (key === "ArrowUp") return "↑"
  if (key === "ArrowDown") return "↓"
  if (key === " ") return "Space"
  return key.length === 1 ? key.toUpperCase() : key
}

/**
 * A shortcut as one string for a tooltip: "⌘Z" on a Mac, "Ctrl+Shift+Z" elsewhere.
 * @param def - The shortcut (already merged with any user remap).
 * @returns The text.
 */
export function formatShortcut(def: ShortcutDef): string {
  const parts = [
    def.ctrlOrCmd ? (IS_MAC ? "⌘" : "Ctrl") : null,
    def.alt ? (IS_MAC ? "⌥" : "Alt") : null,
    def.shift ? (IS_MAC ? "⇧" : "Shift") : null,
    keyName(def.code?.replace(/^Digit/, "") ?? def.key)
  ].filter((p): p is string => p !== null)
  return parts.join(IS_MAC ? "" : "+")
}
