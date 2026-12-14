// Glossary + translation-completeness guard (SRS-I18-011, SRS-I18-005 "100 % coverage"):
//  1. a glossary term in an English message must appear as its Indonesian term in the Indonesian message;
//  2. an Indonesian message identical to its English one must be on the reviewed allow-list
//     (scripts/i18n-same-as-english.json): proper names, units and terms photographers keep in English. A new
//     untranslated message therefore fails the build until someone decides it is meant to be that way.
import { readFileSync } from "node:fs"
import { catalogueSource } from "./i18n-catalogue.ts"

/**
 * Messages of a catalogue file: { key: value } (values may be double- or single-quoted, on the next line).
 * @param source - The catalogue file's text.
 * @returns The messages by key.
 */
export function messagesOf(source: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const m of source.matchAll(/^[ \t]*"([^"]+)":\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/gm))
    out[m[1]] = JSON.parse(
      m[2].startsWith("'")
        ? '"' +
            m[2]
              .slice(1, -1)
              .replaceAll(String.raw`\'`, "'")
              .replaceAll('"', String.raw`\"`) +
            '"'
        : m[2]
    )
  return out
}

/**
 * Escapes a string for use inside a RegExp.
 * @param s - The raw text.
 * @returns The escaped text.
 */
const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)

/**
 * Messages whose Indonesian text lacks the glossary term for an English term they contain.
 * @param en - English messages by key.
 * @param id - Indonesian messages by key.
 * @param terms - Glossary pairs.
 * @returns One message per violation.
 */
export function glossaryViolations(
  en: Record<string, string>,
  id: Record<string, string>,
  terms: { en: string; id: string }[]
): string[] {
  const bad: string[] = []
  for (const [key, text] of Object.entries(en)) {
    const translated = id[key]
    if (translated === undefined) continue
    for (const { en: term, id: idTerm } of terms) {
      const re = new RegExp(String.raw`\b${escape(term)}(?:s|es|ed|ing)?\b`, "i")
      const plain = text.replace(/\{[^}]*\}/g, "") // NOSONAR: short trusted catalogue strings
      if (re.test(plain) && !translated.toLowerCase().includes(idTerm.toLowerCase()))
        bad.push(`"${key}": "${text}" has "${term}", but the Indonesian text lacks "${idTerm}": "${translated}"`)
    }
  }
  return bad
}

/** Style rules of UI/UX §8.1: "kamu", never "Anda"; no slang. */
export const FORBIDDEN: [RegExp, string][] = [
  [/\bAnda\b/, 'use "kamu", not "Anda"'],
  [/\b(nggak|gak|udah|banget|gimana)\b/i, "no slang in the UI"]
]

/**
 * Indonesian messages that break the style guide (e.g. formal "Anda").
 * @param id - Indonesian messages by key.
 * @returns One message per violation.
 */
export function styleViolations(id: Record<string, string>): string[] {
  const bad: string[] = []
  for (const [key, text] of Object.entries(id))
    for (const [re, why] of FORBIDDEN) if (re.test(text)) bad.push(`"${key}": ${why}: "${text}"`)
  return bad
}

/**
 * Keys whose Indonesian text equals the English one (letters only) and are not allow-listed.
 * @param en - English messages by key.
 * @param id - Indonesian messages by key.
 * @param allowed - Keys allowed to stay identical.
 * @returns The untranslated keys.
 */
export function untranslated(en: Record<string, string>, id: Record<string, string>, allowed: string[]): string[] {
  const ok = new Set(allowed)
  return Object.keys(en).filter(k => id[k] === en[k] && /\p{L}{3,}/u.test(en[k]) && !ok.has(k))
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const en = messagesOf(catalogueSource("en"))
  const id = messagesOf(catalogueSource("id"))
  const { terms } = JSON.parse(readFileSync("scripts/glossary-id.json", "utf8"))
  const allowed = JSON.parse(readFileSync("scripts/i18n-same-as-english.json", "utf8")).keys
  const problems = [
    ...glossaryViolations(en, id, terms),
    ...styleViolations(id),
    ...untranslated(en, id, allowed).map(
      k =>
        `"${k}" is identical in Indonesian ("${en[k]}"): translate it or add it to scripts/i18n-same-as-english.json`
    )
  ]
  console.log(
    `i18n glossary: ${Object.keys(en).length} messages, ${terms.length} terms, ${problems.length} problem(s)`
  )
  if (problems.length) {
    console.error("FAIL\n  " + problems.join("\n  "))
    process.exit(1)
  }
}
