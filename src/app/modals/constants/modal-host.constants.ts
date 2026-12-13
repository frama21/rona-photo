import type { ModalEntry } from "@/app/stores/index"

/**
 * Modal registry (ADR-0020): every feature `index.ts` that exports a `modal`, collected at build time. Removing a
 * feature folder removes its modal with no edit here; entries stay lazy (their `page` is `lazy(import("./page"))`).
 */
export const MODALS: ModalEntry[] = Object.values(
  import.meta.glob<ModalEntry | undefined>("/src/features/*/index.ts", { eager: true, import: "modal" })
).filter((m): m is ModalEntry => m !== undefined)
