/**
 * Message formatting (ADR-0007): `{name}` interpolation and one ICU form, `{count, plural, one {# photo} other {#
 * photos}}`, over `Intl.PluralRules` — the only rules two locales need. Anything else is a bug in the message, and the
 * formatter leaves unknown placeholders visible instead of throwing, so a bad string never blanks a screen.
 */
export type Params = Record<string, string | number>

/**
 * Index of the `}` closing the `{` at `open`, honouring nesting; -1 if unbalanced.
 * @param text - The template.
 * @param open - Index of the opening brace.
 * @returns The index of the closing brace, or -1.
 */
function closing(text: string, open: number): number {
  let depth = 0
  for (let i = open; i < text.length; i++) {
    if (text[i] === "{") depth++
    else if (text[i] === "}" && --depth === 0) return i
  }
  return -1
}

/**
 * `one {…} other {…}` → { one: "…", other: "…" }
 * @param body - The plural/select branches text.
 * @returns Branch text by selector.
 */
function branches(body: string): Record<string, string> {
  const out: Record<string, string> = {}
  let i = 0
  while (i < body.length) {
    const open = body.indexOf("{", i)
    if (open < 0) break
    const key = body.slice(i, open).trim()
    const end = closing(body, open)
    if (end < 0) break
    out[key] = body.slice(open + 1, end)
    i = end + 1
  }
  return out
}

/**
 * Fills an ICU-style message: `{name}` placeholders, and `plural` / `select` branches with `#` for the count.
 * @param template - The message template.
 * @param params - Values for the placeholders.
 * @param locale - Locale for plural rules and number formatting.
 * @returns The formatted message.
 */
export function formatMessage(template: string, params: Params = {}, locale = "en"): string {
  let out = ""
  let i = 0
  while (i < template.length) {
    const open = template.indexOf("{", i)
    if (open < 0) {
      out += template.slice(i)
      break
    }
    out += template.slice(i, open)
    const end = closing(template, open)
    if (end < 0) {
      out += template.slice(open)
      break
    }
    const inner = template.slice(open + 1, end)
    const plural = /^\s*(\w+)\s*,\s*plural\s*,([\s\S]*)$/.exec(inner)
    if (plural) {
      const n = Number(params[plural[1]])
      const arms = branches(plural[2])
      const category = new Intl.PluralRules(locale).select(Number.isFinite(n) ? n : 0)
      const chosen = arms[`=${n}`] ?? arms[category] ?? arms.other ?? ""
      out += formatMessage(chosen.replace(/#/g, new Intl.NumberFormat(locale).format(n)), params, locale)
    } else {
      const name = inner.trim()
      out += name in params ? String(params[name]) : `{${name}}`
    }
    i = end + 1
  }
  return out
}
