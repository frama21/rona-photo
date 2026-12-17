import { useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react"
import { answerAmbiguity, decideLater, getAmbiguities, subscribeAmbiguities } from "@/shared/services/catalog"
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/shared/components/ui"
import { formatBytes, formatDate } from "@/shared/helpers"
import { useLocale, useT } from "@/shared/i18n"
import { middle } from "../helpers"

/**
 * Asks which file a catalog entry is when several files share its fingerprint (design-system/foundations/Katalog.mdx):
 * one dialog for all such entries, one at a time. A row only selects; "Use this file" answers (Enter on a chosen row
 * too); "None of these" leaves the entry missing; "Decide later" closes the dialog until the folder is opened again.
 * @returns The dialog, closed while there is nothing to ask.
 */
export function CatalogAmbiguityDialog(): React.JSX.Element | null {
  const t = useT()
  const locale = useLocale()
  const list = useSyncExternalStore(subscribeAmbiguities, getAmbiguities, getAmbiguities)
  const rows = useRef<HTMLDivElement>(null)
  const current = list[0]
  // The chosen candidate of the entry being asked about; reset when the next entry comes up.
  const [chosen, setChosen] = useState<{ id: string; path: string } | null>(null)
  const picked = current && chosen?.id === current.id ? chosen.path : null
  if (!current) return null

  /**
   * Arrow keys move between the rows.
   * @param e - The key event.
   */
  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return
    const all = [...(rows.current?.querySelectorAll<HTMLElement>('[role="radio"]') ?? [])]
    const at = all.indexOf(document.activeElement as HTMLElement)
    all[(at + (e.key === "ArrowDown" ? 1 : all.length - 1)) % all.length]?.focus()
    e.preventDefault()
  }

  const title = t("catalog.ambiguous-title", { path: current.path })
  return (
    <Dialog open onOpenChange={open => !open && decideLater()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {t("catalog.ambiguous-body")}
            {list.length > 1 ? ` ${t("catalog.ambiguous-more", { count: list.length })}` : ""}
          </DialogDescription>
        </DialogHeader>
        {/* oxlint-disable-next-line jsx-a11y/interactive-supports-focus -- the focusable radios inside own focus */}
        <div // NOSONAR: roving tabindex, the checked radio inside is the one tab stop; the group itself stays out of the tab order
          ref={rows}
          role="radiogroup"
          aria-label={title}
          onKeyDown={onKeyDown}
          className="flex flex-col"
        >
          {current.candidates.map(c => (
            <button
              key={c.path}
              type="button"
              role="radio"
              aria-checked={picked === c.path}
              tabIndex={picked === c.path || (!picked && c === current.candidates[0]) ? 0 : -1}
              onClick={() => setChosen({ id: current.id, path: c.path })}
              onKeyDown={e => {
                if (e.key === "Enter" && picked === c.path) {
                  e.preventDefault()
                  void answerAmbiguity(current.id, c.path)
                }
              }}
              className="flex h-10 items-center gap-3 rounded-md px-2 text-left transition-colors duration-(--dur-fast) hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                aria-hidden
                className="grid size-4 shrink-0 place-items-center rounded-full border border-border-strong"
              >
                {picked === c.path && <span className="size-2 rounded-full bg-accent" />}
              </span>
              <span title={c.path} className="min-w-0 flex-1 truncate text-[13px]">
                {middle(c.path)}
              </span>
              <span className="flex shrink-0 gap-3 text-xs text-muted-foreground tabular-nums">
                <span>{formatBytes(c.size, locale)}</span>
                <span>{formatDate(new Date(c.modified).toISOString(), locale)}</span>
              </span>
            </button>
          ))}
        </div>
        <DialogFooter>
          <Button variant="text" onClick={decideLater}>
            {t("catalog.decide-later")}
          </Button>
          <Button variant="outlined" onClick={() => void answerAmbiguity(current.id, null)}>
            {t("catalog.none-of-these")}
          </Button>
          <Button
            variant="flat"
            color="accent"
            disabled={!picked}
            onClick={() => picked && void answerAmbiguity(current.id, picked)}
          >
            {t("catalog.use-file")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
