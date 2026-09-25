/** Lightroom `.lrtemplate` preset import (Lua-table text, best effort). */
import type { EditSettings } from "@/shared/entities/edit-settings"
import { crsValuesToSettings } from "./read.helper"

/**
 * Finds the `settings = { … }` block by brace counting (regex can't balance).
 * @param text - The .lrtemplate source.
 * @returns The block's text, or null when there is none.
 */
function extractSettingsBlock(text: string): string | null {
  const start = text.search(/settings\s*=\s*\{/)
  if (start === -1) return null
  const open = text.indexOf("{", start)
  let depth = 0
  for (let i = open; i < text.length; i++) {
    if (text[i] === "{") depth++
    else if (text[i] === "}") {
      depth--
      if (depth === 0) return text.slice(open + 1, i)
    }
  }
  return null
}

/**
 * Parses a Lightroom .lrtemplate develop preset (a Lua table). Extracts the
 * title (`title = ZSTR "$$$/…=Name"`) and the numeric / boolean pairs inside
 * the `settings = { … }` block, mapped via the same crs keys (no prefix).
 * @param text - The .lrtemplate source.
 * @returns The preset name (if any) and its settings.
 */
export function parseLrtemplate(text: string): {
  name?: string
  settings: Partial<EditSettings>
} {
  let name: string | undefined
  const titleMatch = /title\s*=\s*ZSTR\s*"([^"]*)"/.exec(text)
  if (titleMatch) {
    const raw = titleMatch[1]
    // ZSTR strings look like "$$$/path/to/key=Display Name"
    const eq = raw.startsWith("$$$/") ? raw.indexOf("=") : -1
    name = (eq >= 0 ? raw.slice(eq + 1) : raw).trim() || undefined
  }

  const block = extractSettingsBlock(text)
  const values: Record<string, string> = {}
  if (block) {
    for (const match of block.matchAll(/([A-Za-z0-9_]+)\s*=\s*(-?\d+(?:\.\d+)?|true|false)\b/g)) {
      values[match[1]] = match[2]
    }
  }

  return { name, settings: crsValuesToSettings(values) }
}
