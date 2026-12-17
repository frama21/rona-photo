/**
 * The whole Indonesian catalogue: every `locales/id.ts` part under src/, found by glob and merged into one chunk (loaded
 * through `catalogues` in ../index.ts, never imported by a screen). The parts partition the keys; a key declared in two
 * parts throws in development and tests, and `bun run check:i18n` rejects it too.
 */
import type { Catalogue } from "@/shared/i18n"

const parts = import.meta.glob<Record<string, string>>("/src/**/locales/id.ts", { eager: true, import: "id" })

/**
 * Merges the parts in path order.
 * @returns The merged catalogue.
 */
function merge(): Catalogue {
  const out: Record<string, string> = {}
  for (const [file, part] of Object.entries(parts).sort(([a], [b]) => (a < b ? -1 : Number(a > b))))
    for (const [key, text] of Object.entries(part)) {
      if (import.meta.env.DEV && key in out) throw new Error(`i18n: "${key}" is declared twice (again in ${file})`)
      out[key] = text
    }
  return out as Catalogue
}

export const id: Catalogue = merge()
