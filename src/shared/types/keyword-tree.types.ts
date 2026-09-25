/**
 * Hierarchical keyword utilities (PRD FR-META-005).
 *
 * Keywords are stored as flat slash-separated paths following the
 * "Location/Indonesia/Bali" convention. These helpers derive a display tree
 * and auto-suggestions from those flat lists. Pure functions — no DOM.
 */

export interface KeywordNode {
  /** Leaf segment name, e.g. "Bali". */
  name: string
  /** Full slash-separated path, e.g. "Location/Indonesia/Bali". */
  path: string
  /** Number of images tagged with this path or any descendant of it. */
  count: number
  children: KeywordNode[]
}

/** Minimal catalog shape needed here — lets unit tests pass plain records. */
export interface KeywordSource {
  keywords: readonly string[]
}

export interface MutableNode {
  name: string
  path: string
  count: number
  children: Map<string, MutableNode>
}
