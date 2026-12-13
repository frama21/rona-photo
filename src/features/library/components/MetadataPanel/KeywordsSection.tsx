import { useMemo, useState } from "react"
import { X } from "lucide-react"
import { useAppStore } from "@/app/stores"
import type { ImageRecord } from "@/shared/entities/image-record"
import { collectKeywordSuggestions, splitKeywordPath } from "@/shared/helpers/keyword-tree.helpers"
import { Input } from "@/shared/components/ui"
import { KeywordSetsBlock } from "./KeywordSetsBlock"
import { useT } from "@/shared/i18n"

export function KeywordsSection({ image }: Readonly<{ image: ImageRecord }>) {
  const t = useT()

  const [draft, setDraft] = useState("")
  const images = useAppStore(s => s.catalog.images)

  /** Existing catalog keywords matching the draft, minus ones already assigned. */
  const suggestions = useMemo(() => {
    const assigned = new Set(image.keywords.map(k => k.toLowerCase()))
    return collectKeywordSuggestions(images, draft, 6 + assigned.size)
      .filter(k => !assigned.has(k.toLowerCase()))
      .slice(0, 6)
  }, [images, draft, image.keywords])

  /**
   * The photos keyword edits apply to: the selection, else this photo.
   * @returns The photo ids.
   */
  const targetIds = () => {
    const catalog = useAppStore.getState().catalog
    return catalog.selectedImageIds.length > 0 ? catalog.selectedImageIds : [image.id]
  }

  /** Adds the comma-separated keywords typed in the input. */
  const addDraft = () => {
    const keywords = draft
      .split(",")
      .map(k => splitKeywordPath(k).join("/"))
      .filter(Boolean)
    if (keywords.length === 0) return
    useAppStore.getState().catalog.addKeywords(targetIds(), keywords)
    setDraft("")
  }

  /**
   * Adds a suggested keyword.
   * @param keyword - The keyword path.
   */
  const addSuggestion = (keyword: string) => {
    useAppStore.getState().catalog.addKeywords(targetIds(), [keyword])
    setDraft("")
  }

  return (
    <div className="flex flex-col gap-2">
      {image.keywords.length > 0 && (
        <ul className="flex flex-wrap gap-1" aria-label={t("common.keywords")}>
          {image.keywords.map(kw => (
            <li
              key={kw}
              title={kw}
              className="flex items-center gap-1 rounded-full bg-surface-hover px-2 py-0.5 text-xs text-foreground"
            >
              {splitKeywordPath(kw).pop() ?? kw}
              <button
                type="button"
                aria-label={t("metadata.keywords-section.remove", { keyword: kw })}
                className="-m-1.5 flex size-6 items-center justify-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                onClick={() => useAppStore.getState().catalog.removeKeyword([image.id], kw)}
              >
                <X aria-hidden className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Input
        id="meta-keywords"
        name="meta-keywords"
        aria-label={t("metadata.keywords-section.add-keywords")}
        placeholder={t("metadata.keywords-section.add-keywords-a-b")}
        className="h-7 text-xs"
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onKeyDown={e => {
          if (e.key === "Enter") addDraft()
        }}
      />
      {suggestions.length > 0 && (
        <ul className="flex flex-wrap gap-1" aria-label={t("metadata.keywords-section.keyword-suggestions")}>
          {suggestions.map(kw => (
            <li key={kw}>
              <button
                type="button"
                title={kw}
                className="rounded-full border border-panel-border px-2 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                onClick={() => addSuggestion(kw)}
              >
                {kw}
              </button>
            </li>
          ))}
        </ul>
      )}
      <KeywordSetsBlock image={image} targetIds={targetIds} />
    </div>
  )
}
