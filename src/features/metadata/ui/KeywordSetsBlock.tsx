import { useState } from "react"
import { Plus, Trash2 } from "lucide-react"
import { useAppStore } from "@shared/store"
import type { ImageRecord } from "@engine/domain/image-record"
import { splitKeywordPath } from "@features/catalog"
import { Button, IconTooltip } from "@shared/ui"
import { cn } from "@shared/lib/cn"

/** Reusable keyword sets (FR-META-005): one-click tagging of the selection. */
export function KeywordSetsBlock({ image, targetIds }: { image: ImageRecord; targetIds: () => string[] }) {
  const keywordSets = useAppStore(s => s.catalog.keywordSets)
  const [activeSetId, setActiveSetId] = useState<string | null>(null)
  const activeSet = keywordSets.find(s => s.id === activeSetId) ?? keywordSets[0] ?? null

  const apply = (keywords: string[]) => useAppStore.getState().catalog.addKeywords(targetIds(), keywords)

  const saveCurrent = () => {
    if (image.keywords.length === 0) return
    const name = window.prompt("Name this keyword set:", `Set ${keywordSets.length + 1}`)
    if (name && name.trim()) {
      setActiveSetId(useAppStore.getState().catalog.createKeywordSet(name.trim(), image.keywords))
    }
  }

  return (
    <div className="mt-1 border-t border-panel-border pt-2">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Keyword Sets
        </span>
        <IconTooltip label="Save current keywords as a set" side="left">
          <Button
            variant="ghost"
            size="icon"
            className="h-5 w-5"
            aria-label="Save current keywords as a set"
            disabled={image.keywords.length === 0}
            onClick={saveCurrent}
          >
            <Plus aria-hidden className="size-3.5!" />
          </Button>
        </IconTooltip>
      </div>
      {keywordSets.length === 0 ? (
        <p className="text-[11px] text-muted-foreground/70">
          Add keywords, then save them as a reusable set for one-click tagging.
        </p>
      ) : (
        <>
          <div className="mb-1.5 flex flex-wrap items-center gap-1">
            {keywordSets.map(set => (
              <button
                key={set.id}
                type="button"
                onClick={() => setActiveSetId(set.id)}
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                  activeSet?.id === set.id
                    ? "bg-selection text-primary-foreground"
                    : "bg-muted text-foreground hover:bg-accent"
                )}
              >
                {set.name}
              </button>
            ))}
          </div>
          {activeSet && (
            <div className="space-y-1.5">
              <div className="flex flex-wrap gap-1" aria-label={`Keywords in ${activeSet.name}`}>
                {activeSet.keywords.map(kw => (
                  <button
                    key={kw}
                    type="button"
                    title={`Apply ${kw}`}
                    className="rounded-full border border-panel-border px-2 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    onClick={() => apply([kw])}
                  >
                    {splitKeywordPath(kw).pop() ?? kw}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-6 text-xs"
                  onClick={() => apply(activeSet.keywords)}
                >
                  Apply all
                </Button>
                <IconTooltip label="Delete set" side="right">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 text-status-error"
                    aria-label={`Delete keyword set ${activeSet.name}`}
                    onClick={() => {
                      if (window.confirm(`Delete keyword set “${activeSet.name}”?`)) {
                        useAppStore.getState().catalog.deleteKeywordSet(activeSet.id)
                      }
                    }}
                  >
                    <Trash2 aria-hidden className="size-3.5!" />
                  </Button>
                </IconTooltip>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
