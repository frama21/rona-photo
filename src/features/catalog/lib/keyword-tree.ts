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

interface MutableNode {
  name: string
  path: string
  count: number
  children: Map<string, MutableNode>
}

/**
 * Splits a raw keyword into trimmed, non-empty path segments.
 * @param keyword - The keyword, e.g. `Trip/Bali`.
 * @returns The path segments.
 */
export function splitKeywordPath(keyword: string): string[] {
  return keyword
    .split("/")
    .map(segment => segment.trim())
    .filter(Boolean)
}

/**
 * Turns one tree level into sorted, immutable nodes (recursively).
 * @param level - The level's nodes by lowercased name.
 * @returns The nodes.
 */
function finalize(level: Map<string, MutableNode>): KeywordNode[] {
  return [...level.values()]
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }))
    .map(node => ({
      name: node.name,
      path: node.path,
      count: node.count,
      children: finalize(node.children)
    }))
}

/**
 * Builds the keyword hierarchy across the catalog. Each node's count is the
 * number of distinct images tagged at that path or below — an image tagged
 * with both "Location/Indonesia" and "Location/Indonesia/Bali" is counted
 * once per node on the shared prefix.
 * @param images - Photos with their keywords.
 * @returns The root nodes.
 */
export function buildKeywordTree(images: readonly KeywordSource[]): KeywordNode[] {
  const roots = new Map<string, MutableNode>()

  for (const image of images) {
    /** Prefix paths already counted for this image (lowercased). */
    const counted = new Set<string>()

    for (const raw of image.keywords) {
      let level = roots
      let path = ""
      for (const segment of splitKeywordPath(raw)) {
        path = path ? `${path}/${segment}` : segment
        const key = segment.toLowerCase()
        let node = level.get(key)
        if (!node) {
          node = { name: segment, path, count: 0, children: new Map() }
          level.set(key, node)
        }
        const pathKey = path.toLowerCase()
        if (!counted.has(pathKey)) {
          counted.add(pathKey)
          node.count += 1
        }
        level = node.children
      }
    }
  }

  return finalize(roots)
}

/**
 * Collects unique keyword paths across the catalog whose path contains a
 * segment matching `query` (case-insensitive substring). Returns full paths,
 * alphabetically sorted, capped at `limit`. Blank queries yield no results.
 * @param images - Photos with their keywords.
 * @param query - The typed text.
 * @param limit - Maximum number of suggestions.
 * @returns The matching keyword paths.
 */
export function collectKeywordSuggestions(images: readonly KeywordSource[], query: string, limit = 6): string[] {
  const q = query.trim().toLowerCase()
  if (!q || limit <= 0) return []

  /** lowercased path -> first-seen canonical spelling */
  const matches = new Map<string, string>()
  for (const image of images) {
    for (const raw of image.keywords) {
      const segments = splitKeywordPath(raw)
      if (segments.length === 0) continue
      const canonical = segments.join("/")
      const key = canonical.toLowerCase()
      if (matches.has(key)) continue
      if (segments.some(segment => segment.toLowerCase().includes(q))) {
        matches.set(key, canonical)
      }
    }
  }

  return [...matches.values()]
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }))
    .slice(0, limit)
}
