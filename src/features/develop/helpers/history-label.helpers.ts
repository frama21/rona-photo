import type { t as Translate } from "@/shared/i18n"
import { HISTORY_QUALIFIERS } from "../constants/history-labels.constants"
import {
  HISTORY_PHRASE_LIST as PHRASES,
  KNOWN_HISTORY_LABELS as known
} from "../constants/history-label.constants"

/**
 * A history label in the active language. Entries are stored in English (older saved histories stay valid), so the
 * leading qualifier ("Reset", "Mask"...) and the phrase ("Tint", "Auto White Balance") are translated at render and
 * the rest (the value, a name the user typed) is kept as is.
 * @param t - The translate function.
 * @param label - The stored English label.
 * @returns The label to show.
 */
export function historyLabelText(t: typeof Translate, label: string): string {
  if (known[label]) return t(known[label])
  let rest = label
  const parts: string[] = []
  for (let guard = 0; guard < 3; guard++) {
    const q = Object.keys(HISTORY_QUALIFIERS).find(w => rest.startsWith(`${w} `))
    if (!q) break
    parts.push(t(HISTORY_QUALIFIERS[q]))
    rest = rest.slice(q.length + 1)
  }
  const hit = PHRASES.find(([text]) => rest === text || rest.startsWith(`${text} `))
  if (hit) {
    parts.push(t(known[hit[0]]))
    rest = rest.slice(hit[0].length).replace(/ (On|Off)$/, (_, w: string) => ` ${t(known[w])}`)
    return parts.join(" ") + rest
  }
  return parts.length ? `${parts.join(" ")} ${rest}` : label
}
