import type { MessageKey } from "@/shared/i18n/index"
import { LABELS } from "./labels.constants"
import { HISTORY_PHRASES } from "./history-labels.constants"

/** Every stored English history phrase with its message key. */
export const KNOWN_HISTORY_LABELS: Readonly<Record<string, MessageKey>> = { ...LABELS, ...HISTORY_PHRASES }

/** The phrases longest first, so "Vignetting Mid" wins over "Vignetting". */
export const HISTORY_PHRASE_LIST: ReadonlyArray<readonly [string, MessageKey]> = Object.entries(
  KNOWN_HISTORY_LABELS
).sort((a, b) => b[0].length - a[0].length)
