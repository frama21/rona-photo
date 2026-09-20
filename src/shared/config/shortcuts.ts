/** Keyboard shortcut definitions (UID §11.1, PRD FR-SYS-003). */

/** A user-remappable key combination (FR-SYS-003 customization). */
export interface ShortcutBinding {
  key: string
  ctrlOrCmd?: boolean
  shift?: boolean
  alt?: boolean
}

export interface ShortcutDef {
  /** KeyboardEvent.key value (lowercase for letters). */
  key: string
  /**
   * Characters that mean the same key on other layouts or the numpad — '+' is
   * Shift+'=' on US layouts but bare '+' on a numpad. Shift is not checked for
   * these, because the shifted state is already baked into the character.
   */
  altKeys?: readonly string[]
  ctrlOrCmd?: boolean
  shift?: boolean
  alt?: boolean
  /** Views where the shortcut applies; omit = global. */
  context?: "library" | "develop"
  description: string
}

export const SHORTCUTS = {
  gridView: { key: "g", description: "Go to Grid (Library) view" },
  developView: { key: "d", description: "Go to Develop view" },
  loupeView: { key: "e", description: "Loupe view" },
  fullscreen: { key: "f", description: "Toggle fullscreen" },
  lightsOut: { key: "l", description: "Lights out (dim the chrome)" },
  beforeAfter: { key: "\\", context: "develop", description: "Before/After toggle" },
  rate1: { key: "1", description: "Rate 1 star" },
  rate2: { key: "2", description: "Rate 2 stars" },
  rate3: { key: "3", description: "Rate 3 stars" },
  rate4: { key: "4", description: "Rate 4 stars" },
  rate5: { key: "5", description: "Rate 5 stars" },
  labelRed: { key: "6", description: "Red label" },
  labelYellow: { key: "7", description: "Yellow label" },
  labelGreen: { key: "8", description: "Green label" },
  labelBlue: { key: "9", description: "Blue label" },
  // UID §11.1 gives the labels the whole '6-0' row, and separately gives
  // Develop's '0' to Fit to Screen. Context beats global in the dispatcher, so
  // both rows hold: '0' labels purple in Library and fits in Develop.
  labelPurple: { key: "0", context: "library", description: "Purple label" },
  flagPick: { key: "p", description: "Flag as Pick" },
  flagReject: { key: "x", description: "Flag as Reject" },
  flagUnflag: { key: "u", description: "Remove flag" },
  undo: { key: "z", ctrlOrCmd: true, description: "Undo" },
  redo: { key: "z", ctrlOrCmd: true, shift: true, description: "Redo" },
  selectAll: { key: "a", ctrlOrCmd: true, context: "library", description: "Select all" },
  deselect: { key: "d", ctrlOrCmd: true, description: "Deselect all" },
  zoomIn: { key: "=", altKeys: ["+"], context: "develop", description: "Zoom in" },
  zoomOut: { key: "-", altKeys: ["_"], context: "develop", description: "Zoom out" },
  zoomFit: { key: "0", context: "develop", description: "Fit to screen" },
  cropTool: { key: "r", context: "develop", description: "Crop tool" },
  spotTool: { key: "q", context: "develop", description: "Spot removal" },
  redEyeTool: { key: "q", shift: true, context: "develop", description: "Red eye removal" },
  brushTool: { key: "k", context: "develop", description: "Adjustment brush" },
  linearTool: { key: "m", context: "develop", description: "Linear gradient mask" },
  radialTool: { key: "m", shift: true, context: "develop", description: "Radial gradient mask" },
  quickExport: { key: "e", ctrlOrCmd: true, shift: true, description: "Quick export" },
  prevImage: { key: "ArrowLeft", description: "Previous image" },
  nextImage: { key: "ArrowRight", description: "Next image" }
} as const satisfies Record<string, ShortcutDef>

export type ShortcutAction = keyof typeof SHORTCUTS

/** Per-action user remaps, persisted in the UI store (FR-SYS-003). */
export type ShortcutOverrides = Partial<Record<ShortcutAction, ShortcutBinding>>

/**
 * Merges a user override over a default definition. An override replaces the
 * key + modifiers outright (and clears `altKeys`, since it is an explicit
 * combination) while keeping the action's context and description.
 */
export function effectiveShortcut(def: ShortcutDef, override?: ShortcutBinding): ShortcutDef {
  if (!override) return def
  return {
    key: override.key,
    ctrlOrCmd: override.ctrlOrCmd,
    shift: override.shift,
    alt: override.alt,
    context: def.context,
    description: def.description
  }
}

export function matchShortcut(e: KeyboardEvent, def: ShortcutDef): boolean {
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
  const cmd = e.metaKey || e.ctrlKey
  if (!!def.ctrlOrCmd !== cmd) return false
  if (!!def.alt !== e.altKey) return false
  if (key === def.key) return !!def.shift === e.shiftKey
  return def.altKeys?.includes(key) ?? false
}

/** A printable-character shortcut (WCAG 2.1.4): one character, no Ctrl/Cmd/Alt. Arrow keys and chords are not. */
export function isCharacterShortcut(def: ShortcutDef): boolean {
  return def.key.length === 1 && !def.ctrlOrCmd && !def.alt
}

const sameCombo = (a: ShortcutDef, b: ShortcutDef): boolean =>
  a.key === b.key && !!a.ctrlOrCmd === !!b.ctrlOrCmd && !!a.shift === !!b.shift && !!a.alt === !!b.alt

/**
 * The action that already uses `binding` in a context that overlaps `action`'s (a global shortcut overlaps every
 * context; two shortcuts in different views may share a key, as `0` does). null when the binding is free.
 */
export function findShortcutConflict(
  action: ShortcutAction,
  binding: ShortcutBinding,
  overrides: ShortcutOverrides
): ShortcutAction | null {
  const mine: ShortcutDef = { ...binding, description: "", context: (SHORTCUTS[action] as ShortcutDef).context }
  for (const [name, base] of Object.entries(SHORTCUTS) as Array<[ShortcutAction, ShortcutDef]>) {
    if (name === action) continue
    const other = effectiveShortcut(base, overrides[name])
    const overlap = !mine.context || !other.context || mine.context === other.context
    if (overlap && sameCombo(mine, other)) return name
  }
  return null
}
