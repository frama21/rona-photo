/** Keyboard shortcut definitions (UID §11.1, PRD FR-SYS-003). */

/** A user-remappable key combination (FR-SYS-003 customization). */
export interface ShortcutBinding {
  key: string
  /** Physical key for digits (`Digit1`; the numpad maps onto it): Shift+1 types "!" on one layout and "1" on another. */
  code?: string
  ctrlOrCmd?: boolean
  shift?: boolean
  alt?: boolean
}

export interface ShortcutDef {
  /** KeyboardEvent.key value (lowercase for letters). */
  key: string
  /** KeyboardEvent.code for digit shortcuts (`Digit1`); when set it is matched instead of `key`, so Shift+1 works on every layout. */
  code?: string
  /**
   * Characters that mean the same key on other layouts or the numpad — '+' is
   * Shift+'=' on US layouts but bare '+' on a numpad. Shift is not checked for
   * these, because the shifted state is already baked into the character.
   */
  altKeys?: readonly string[]
  ctrlOrCmd?: boolean
  shift?: boolean
  /** With `code`: the key also works with Shift held (the old bare digits and the suite's Shift+digits both rate and label). */
  anyShift?: boolean
  alt?: boolean
  /** Views where the shortcut applies; omit = global. */
  context?: "library" | "develop"
}

export const SHORTCUTS = {
  gridView: { key: "g" },
  developView: { key: "d" },
  loupeView: { key: "e" },
  fullscreen: { key: "f" },
  // Opens the shortcuts reference (design system: ShortcutHelp, the General group always carries "?").
  shortcutsHelp: { key: "?", shift: true },
  lightsOut: { key: "l" },
  beforeAfter: { key: "\\", context: "develop" },
  // Catalogue marks: the bare digits 1-5 rate and 6-9 label (as before); the suite's Shift+digits (ADR-0039) work too,
  // Shift+0 clears. In Library 0 labels purple; in Develop it fits. Digits match the physical key (KeyboardEvent.code).
  rate0: { key: "0", code: "Digit0", shift: true },
  rate1: { key: "1", code: "Digit1", anyShift: true },
  rate2: { key: "2", code: "Digit2", anyShift: true },
  rate3: { key: "3", code: "Digit3", anyShift: true },
  rate4: { key: "4", code: "Digit4", anyShift: true },
  rate5: { key: "5", code: "Digit5", anyShift: true },
  labelRed: { key: "6", code: "Digit6", anyShift: true },
  labelYellow: { key: "7", code: "Digit7", anyShift: true },
  labelGreen: { key: "8", code: "Digit8", anyShift: true },
  labelBlue: { key: "9", code: "Digit9", anyShift: true },
  labelPurple: { key: "0", code: "Digit0", context: "library" },
  flagPick: { key: "p" },
  flagReject: { key: "x" },
  flagUnflag: { key: "u" },
  undo: { key: "z", ctrlOrCmd: true },
  redo: { key: "z", ctrlOrCmd: true, shift: true },
  selectAll: { key: "a", ctrlOrCmd: true, context: "library" },
  deselect: { key: "d", ctrlOrCmd: true },
  zoomIn: { key: "=", altKeys: ["+"], context: "develop" },
  zoomOut: { key: "-", altKeys: ["_"], context: "develop" },
  zoomFit: { key: "0", context: "develop" },
  cropTool: { key: "r", context: "develop" },
  spotTool: { key: "q", context: "develop" },
  redEyeTool: { key: "q", shift: true, context: "develop" },
  brushTool: { key: "k", context: "develop" },
  linearTool: { key: "m", context: "develop" },
  radialTool: { key: "m", shift: true, context: "develop" },
  quickExport: { key: "e", ctrlOrCmd: true, shift: true },
  prevImage: { key: "ArrowLeft" },
  nextImage: { key: "ArrowRight" }
} as const satisfies Record<string, ShortcutDef>

export type ShortcutAction = keyof typeof SHORTCUTS

/** Per-action user remaps, persisted in the UI store (FR-SYS-003). */
export type ShortcutOverrides = Partial<Record<ShortcutAction, ShortcutBinding>>

/**
 * Merges a user override over a default definition. An override replaces the
 * key + modifiers outright (and clears `altKeys`, since it is an explicit
 * combination) while keeping the action's context and description.
 * @param def - The default shortcut.
 * @param override - The user's binding, if any.
 * @returns The shortcut to use.
 */
export function effectiveShortcut(def: ShortcutDef, override?: ShortcutBinding): ShortcutDef {
  if (!override) return def
  return {
    key: override.key,
    code: override.code,
    ctrlOrCmd: override.ctrlOrCmd,
    shift: override.shift,
    alt: override.alt,
    context: def.context
  }
}

/**
 * Whether a key event triggers a shortcut (Ctrl and Cmd are treated alike).
 * @param e - The key event.
 * @param def - The shortcut.
 * @returns True on a match.
 */
export function matchShortcut(e: KeyboardEvent, def: ShortcutDef): boolean {
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
  const cmd = e.metaKey || e.ctrlKey
  if (!!def.ctrlOrCmd !== cmd) return false
  if (!!def.alt !== e.altKey) return false
  if (def.code)
    return (def.anyShift || !!def.shift === e.shiftKey) && e.code.replace(/^Numpad(\d)$/, "Digit$1") === def.code
  if (key === def.key) return !!def.shift === e.shiftKey
  return def.altKeys?.includes(key) ?? false
}

/**
 * A printable-character shortcut (WCAG 2.1.4): one character, no Ctrl/Cmd/Alt. Arrow keys and chords are not.
 * @param def - The shortcut.
 * @returns True for a single printable character.
 */
export function isCharacterShortcut(def: ShortcutDef): boolean {
  return def.key.length === 1 && !def.ctrlOrCmd && !def.alt
}

/**
 * The key a shortcut is matched on: the physical code for digits, the character otherwise.
 * @param d - The shortcut or binding.
 * @returns A comparable key id.
 */
const comboKey = (d: { key: string; code?: string }): string =>
  d.code ?? (/^\d$/.test(d.key) ? `Digit${d.key}` : d.key)

/**
 * Whether two shortcuts use the same key and modifiers.
 * @param a - One shortcut.
 * @param b - The other shortcut.
 * @returns True when they are the same combination.
 */
const sameCombo = (a: ShortcutDef, b: ShortcutDef): boolean =>
  comboKey(a) === comboKey(b) &&
  !!a.ctrlOrCmd === !!b.ctrlOrCmd &&
  (a.anyShift || b.anyShift || !!a.shift === !!b.shift) &&
  !!a.alt === !!b.alt

/**
 * The action that already uses `binding` in a context that overlaps `action`'s (a global shortcut overlaps every
 * context; two shortcuts in different views may share a key, as `0` does). null when the binding is free.
 * @param action - The action being rebound.
 * @param binding - The new key combination.
 * @param overrides - The user's current overrides.
 * @returns The conflicting action, or null.
 */
export function findShortcutConflict(
  action: ShortcutAction,
  binding: ShortcutBinding,
  overrides: ShortcutOverrides
): ShortcutAction | null {
  const mine: ShortcutDef = { ...binding, context: (SHORTCUTS[action] as ShortcutDef).context }
  for (const [name, base] of Object.entries(SHORTCUTS) as Array<[ShortcutAction, ShortcutDef]>) {
    if (name === action) continue
    const other = effectiveShortcut(base, overrides[name])
    const overlap = !mine.context || !other.context || mine.context === other.context
    if (overlap && sameCombo(mine, other)) return name
  }
  return null
}
