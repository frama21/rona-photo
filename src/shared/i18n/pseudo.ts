/**
 * Pseudo-locale for development (SRS-I18-006): accented letters and ~40 % more length, so clipped or overlapping copy
 * shows up long before a translation exists. `{placeholders}` and ICU plural syntax are left intact.
 */
const MAP: Record<string, string> = {
  a: "á",
  e: "é",
  i: "í",
  o: "ó",
  u: "ú",
  y: "ý",
  A: "Á",
  E: "É",
  I: "Í",
  O: "Ó",
  U: "Ú",
  c: "ç",
  n: "ñ",
  s: "š"
}

/**
 * Pseudo-localises text for testing: accents every letter and pads it ~40 %, leaving `{…}` placeholders intact.
 * @param text - The English text.
 * @returns The pseudo-localised text.
 */
export function pseudo(text: string): string {
  let out = ""
  let depth = 0
  let letters = 0
  for (const ch of text) {
    if (ch === "{") depth++
    // inside braces (params, plural keywords) nothing is touched; text inside plural arms is depth > 1 and is padded too
    out += depth === 1 ? ch : (MAP[ch] ?? ch)
    if (depth !== 1 && /\p{L}/u.test(ch)) letters++
    if (ch === "}") depth = Math.max(0, depth - 1)
  }
  const padding = "·".repeat(Math.ceil(letters * 0.4))
  return `[${out}${padding}]`
}
