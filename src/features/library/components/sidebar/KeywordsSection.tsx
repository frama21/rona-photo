import { useMemo, useState } from "react"
import { ChevronRight, Tag } from "lucide-react"
import { buildKeywordTree } from "@/shared/helpers/keyword-tree.helpers"
import type { KeywordNode } from "@/shared/types/keyword-tree.types"
import { useAppStore } from "@/app/stores"
import { cn } from "@/shared/helpers/cn.helpers"
import { SectionHeader } from "./Parts"
import { useT } from "@/shared/i18n"

/** One row of the hierarchical keyword tree (PRD FR-META-005), rendered recursively. */
function KeywordTreeRow({
  node,
  depth,
  expanded,
  onToggle,
  activePath,
  onSelect
}: Readonly<{
  node: KeywordNode
  depth: number
  expanded: ReadonlySet<string>
  onToggle: (path: string) => void
  activePath: string
  onSelect: (path: string) => void
}>) {
  const t = useT()

  const isExpanded = expanded.has(node.path)
  const hasChildren = node.children.length > 0
  const active = activePath === node.path

  return (
    <>
      <div className="flex items-center" style={{ paddingLeft: depth * 12 }}>
        {hasChildren ? (
          <button
            type="button"
            aria-label={t(isExpanded ? "library.keywords-section.collapse" : "library.keywords-section.expand", {
              name: node.name
            })}
            aria-expanded={isExpanded}
            className="ml-1 flex size-6 shrink-0 pointer-coarse:size-11 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            onClick={() => onToggle(node.path)}
          >
            <ChevronRight aria-hidden className={cn("h-3 w-3 transition-transform", isExpanded && "rotate-90")} />
          </button>
        ) : (
          <span aria-hidden className="ml-1 size-6 shrink-0 pointer-coarse:size-11" />
        )}
        <button
          type="button"
          title={node.path}
          onClick={() => onSelect(node.path)}
          className={cn(
            "flex h-11 min-w-0 flex-1 items-center gap-2 pl-1 pr-4 text-left text-sm md:h-8",
            "transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
            active ? "bg-selection/20 text-foreground" : "text-muted-foreground"
          )}
          aria-current={active ? "true" : undefined}
        >
          <Tag aria-hidden className="h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 flex-1 truncate">{node.name}</span>
          <span className="shrink-0 tabular-nums text-muted-foreground">{node.count}</span>
        </button>
      </div>
      {isExpanded &&
        node.children.map(child => (
          <KeywordTreeRow
            key={child.path}
            node={child}
            depth={depth + 1}
            expanded={expanded}
            onToggle={onToggle}
            activePath={activePath}
            onSelect={onSelect}
          />
        ))}
    </>
  )
}

/** KEYWORDS (PRD FR-META-005): the tree filters the grid by searching the keyword path. */
export function KeywordsSection() {
  const t = useT()

  const images = useAppStore(s => s.catalog.images)
  const search = useAppStore(s => s.catalog.filter.search)
  const setFilter = useAppStore(s => s.catalog.setFilter)
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set())
  const keywordTree = useMemo(() => buildKeywordTree(images), [images])

  return (
    <section>
      <SectionHeader title={t("common.keywords")} />
      {keywordTree.length === 0 && (
        <p className="px-4 py-1 text-xs text-muted-foreground">{t("library.keywords-section.no-keywords-yet")}</p>
      )}
      {keywordTree.map(node => (
        <KeywordTreeRow
          key={node.path}
          node={node}
          depth={0}
          expanded={expanded}
          onToggle={path =>
            setExpanded(prev => {
              const next = new Set(prev)
              if (next.has(path)) next.delete(path)
              else next.add(path)
              return next
            })
          }
          activePath={search}
          onSelect={path => setFilter({ search: path })}
        />
      ))}
    </section>
  )
}
