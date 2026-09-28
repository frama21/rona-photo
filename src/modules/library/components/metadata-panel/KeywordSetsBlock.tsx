import { useState } from "react"
import { Plus, Trash2 } from "lucide-react"
import { useAppStore } from "@/app/stores"
import type { ImageRecord } from "@/shared/entities/image-record"
import { splitKeywordPath } from "@/shared/helpers/keyword-tree.helper"
import { Button, confirmDialog, IconTooltip, promptDialog } from "@/shared/components/ui"
import { cn } from "@/shared/helpers/cn.helper"
import { useT } from "@/shared/i18n"

/** Reusable keyword sets (FR-META-005): one-click tagging of the selection. */
export function KeywordSetsBlock({
  image,
  targetIds
}: Readonly<{ image: ImageRecord; targetIds: () => string[] }>) {
  const t = useT()

  const keywordSets = useAppStore(s => s.catalog.keywordSets)
  const [activeSetId, setActiveSetId] = useState<string | null>(null)
  const activeSet = keywordSets.find(s => s.id === activeSetId) ?? keywordSets[0] ?? null

  /**
   * Adds a keyword set to the target photos.
   * @param keywords - The set's keywords.
   * @returns Nothing.
   */
  const apply = (keywords: string[]) => useAppStore.getState().catalog.addKeywords(targetIds(), keywords)

  /** Saves this photo's keywords as a named keyword set. */
  const saveCurrent = async () => {
    if (image.keywords.length === 0) return
    const label = t("metadata.keyword-sets-block.name-prompt")
    const name = await promptDialog({
      title: label,
      label,
      defaultValue: t("metadata.keyword-sets-block.default-name", { number: keywordSets.length + 1 })
    })
    if (name) setActiveSetId(useAppStore.getState().catalog.createKeywordSet(name, image.keywords))
  }

  return (
    <div className="mt-1 border-t border-panel-border pt-2">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {t("metadata.keyword-sets-block.keyword-sets")}
        </span>
        <IconTooltip label={t("metadata.keyword-sets-block.save-current-keywords-as")} side="left">
          <Button
            variant="ghost"
            size="icon"
            className="h-5 w-5"
            aria-label={t("metadata.keyword-sets-block.save-current-keywords-as")}
            disabled={image.keywords.length === 0}
            onClick={saveCurrent}
          >
            <Plus aria-hidden className="size-3.5!" />
          </Button>
        </IconTooltip>
      </div>
      {keywordSets.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t("metadata.keyword-sets-block.add-keywords-then-save")}</p>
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
                    : "bg-surface-hover text-foreground hover:bg-surface-hover"
                )}
              >
                {set.name}
              </button>
            ))}
          </div>
          {activeSet && (
            <div className="space-y-1.5">
              <div
                className="flex flex-wrap gap-1"
                aria-label={t("metadata.keyword-sets-block.keywords-in", { name: activeSet.name })}
              >
                {activeSet.keywords.map(kw => (
                  <button
                    key={kw}
                    type="button"
                    title={t("metadata.keyword-sets-block.apply", { keyword: kw })}
                    className="rounded-full border border-panel-border px-2 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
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
                  {t("metadata.keyword-sets-block.apply-all")}
                </Button>
                <IconTooltip label={t("metadata.keyword-sets-block.delete-set")} side="right">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 text-status-error"
                    aria-label={t("metadata.keyword-sets-block.delete", { name: activeSet.name })}
                    onClick={() => {
                      const id = activeSet.id
                      void confirmDialog({
                        title: t("metadata.keyword-sets-block.confirm-delete", { name: activeSet.name }),
                        destructive: true
                      }).then(ok => ok && useAppStore.getState().catalog.deleteKeywordSet(id))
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
