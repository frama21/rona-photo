import { IMPORTABLE_EXTENSIONS } from "@/core/codecs/decode/constants"

/**
 * What the file picker offers: every image the browser knows plus every extension of the one format table, so the
 * picker cannot drift from what import accepts.
 */
export const ACCEPT = ["image/*", ...[...IMPORTABLE_EXTENSIONS].map(ext => `.${ext}`)].join(",")
