import { describe, it, expect } from "vitest"
import {
  buildKeywordTree,
  collectKeywordSuggestions,
  splitKeywordPath
} from "@/shared/helpers/keyword-tree.helpers"
import type { KeywordNode } from "@/shared/types/keyword-tree.types"

function img(...keywords: string[]): { keywords: string[] } {
  return { keywords }
}

function findNode(nodes: KeywordNode[], path: string): KeywordNode | undefined {
  for (const node of nodes) {
    if (node.path === path) return node
    const hit = findNode(node.children, path)
    if (hit) return hit
  }
  return undefined
}

describe("splitKeywordPath", () => {
  it("splits on slashes and trims segments", () => {
    expect(splitKeywordPath(" Location / Indonesia /Bali ")).toEqual(["Location", "Indonesia", "Bali"])
  })

  it("drops empty segments", () => {
    expect(splitKeywordPath("a//b/")).toEqual(["a", "b"])
    expect(splitKeywordPath("")).toEqual([])
    expect(splitKeywordPath("  /  ")).toEqual([])
  })
})

describe("buildKeywordTree", () => {
  it("returns an empty tree for no images or no keywords", () => {
    expect(buildKeywordTree([])).toEqual([])
    expect(buildKeywordTree([img()])).toEqual([])
  })

  it("builds nested nodes from slash paths", () => {
    const tree = buildKeywordTree([img("Location/Indonesia/Bali")])
    expect(tree).toHaveLength(1)
    expect(tree[0].name).toBe("Location")
    expect(tree[0].path).toBe("Location")
    expect(tree[0].children[0].name).toBe("Indonesia")
    expect(tree[0].children[0].path).toBe("Location/Indonesia")
    expect(tree[0].children[0].children[0].path).toBe("Location/Indonesia/Bali")
  })

  it("counts distinct images per node, including ancestors", () => {
    const tree = buildKeywordTree([
      img("Location/Indonesia/Bali"),
      img("Location/Indonesia/Jakarta"),
      img("Location/Japan")
    ])
    expect(findNode(tree, "Location")?.count).toBe(3)
    expect(findNode(tree, "Location/Indonesia")?.count).toBe(2)
    expect(findNode(tree, "Location/Indonesia/Bali")?.count).toBe(1)
    expect(findNode(tree, "Location/Japan")?.count).toBe(1)
  })

  it("counts an image once per node even with overlapping keyword paths", () => {
    const tree = buildKeywordTree([img("Location/Indonesia", "Location/Indonesia/Bali", "Location/Japan")])
    expect(findNode(tree, "Location")?.count).toBe(1)
    expect(findNode(tree, "Location/Indonesia")?.count).toBe(1)
    expect(findNode(tree, "Location/Indonesia/Bali")?.count).toBe(1)
  })

  it("merges segments case-insensitively, keeping first-seen spelling", () => {
    const tree = buildKeywordTree([img("Travel/Bali"), img("travel/bali")])
    expect(tree).toHaveLength(1)
    expect(tree[0].name).toBe("Travel")
    expect(tree[0].count).toBe(2)
    expect(tree[0].children).toHaveLength(1)
    expect(tree[0].children[0].count).toBe(2)
  })

  it("sorts siblings alphabetically", () => {
    const tree = buildKeywordTree([img("zebra", "apple", "Mango")])
    expect(tree.map(n => n.name)).toEqual(["apple", "Mango", "zebra"])
  })

  it("treats flat keywords as root nodes", () => {
    const tree = buildKeywordTree([img("sunset"), img("sunset")])
    expect(tree).toEqual([{ name: "sunset", path: "sunset", count: 2, children: [] }])
  })
})

describe("collectKeywordSuggestions", () => {
  const catalog = [
    img("Location/Indonesia/Bali", "sunset"),
    img("Location/Indonesia/Jakarta"),
    img("People/Family", "sunset")
  ]

  it("returns nothing for a blank query", () => {
    expect(collectKeywordSuggestions(catalog, "")).toEqual([])
    expect(collectKeywordSuggestions(catalog, "   ")).toEqual([])
  })

  it("matches any path segment case-insensitively", () => {
    expect(collectKeywordSuggestions(catalog, "indo")).toEqual([
      "Location/Indonesia/Bali",
      "Location/Indonesia/Jakarta"
    ])
    expect(collectKeywordSuggestions(catalog, "BALI")).toEqual(["Location/Indonesia/Bali"])
  })

  it("dedupes keywords shared across images", () => {
    expect(collectKeywordSuggestions(catalog, "sunset")).toEqual(["sunset"])
  })

  it("respects the limit", () => {
    expect(collectKeywordSuggestions(catalog, "a", 2)).toHaveLength(2)
    expect(collectKeywordSuggestions(catalog, "a", 0)).toEqual([])
  })

  it("does not match substrings spanning segment boundaries", () => {
    expect(collectKeywordSuggestions(catalog, "indonesia/bali")).toEqual([])
  })
})
