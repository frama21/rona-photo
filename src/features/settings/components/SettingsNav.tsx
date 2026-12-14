import { useEffect, useRef, type KeyboardEvent } from "react"
import { useAppStore } from "@/app/stores"
import { cn } from "@/shared/helpers"
import { useT } from "@/shared/i18n"
import { SECTIONS as ALL_SECTIONS } from "../constants"
import { useFinePointer } from "../hooks"

/**
 * The section list, a vertical tablist (a row of tabs on a phone). The section lives in the store so callers can
 * deep-link into it — the Welcome footer's About link opens this dialog already on About.
 */
export function SettingsNav() {
  const t = useT()
  const section = useAppStore(s => s.ui.settingsSection)
  const setSection = useAppStore(s => s.ui.setSettingsSection)
  const fine = useFinePointer()
  const listRef = useRef<HTMLDivElement>(null)
  // The phone layout has no keyboard to learn shortcuts for and no AI agent: no Shortcuts, no MCP (user 2026-12-14).
  const sections = fine ? ALL_SECTIONS : ALL_SECTIONS.filter(s => s.id !== "mcp" && s.id !== "shortcuts")
  // A section the phone layout hides (opened earlier on a desktop, say) shows About instead.
  const current = sections.some(s => s.id === section) ? section : "about"

  // On a phone the tab row scrolls sideways: keep the chosen tab in view (scroll-px keeps an 8 px margin).
  useEffect(() => {
    listRef.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView?.({ inline: "nearest", block: "nearest" })
  }, [current])

  /**
   * Arrows move the section and focus; Home and End jump to the ends. Only the selected tab is in the Tab order.
   * @param e - The key event.
   */
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const last = sections.length - 1
    const i = sections.findIndex(s => s.id === current)
    const step =
      e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0
    if (!step && e.key !== "Home" && e.key !== "End") return
    const next = e.key === "Home" ? 0 : e.key === "End" ? last : (i + step + last + 1) % (last + 1)
    e.preventDefault()
    setSection(sections[next].id)
    e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus()
  }

  return (
    // The tabs inside are the focusable parts; the list only receives their key presses.
    // oxlint-disable-next-line jsx-a11y/interactive-supports-focus
    <div
      ref={listRef}
      role="tablist"
      aria-orientation="vertical"
      aria-label={t("settings.settings-dialog.settings-sections")}
      onKeyDown={onKeyDown}
      className="no-scrollbar scroll-fade-x flex min-w-0 shrink-0 scroll-px-2 gap-1 overflow-x-auto border-b border-border px-4 py-1.5 sm:flex-col sm:overflow-x-visible sm:border-b-0 sm:border-r sm:py-2 sm:pr-3"
    >
      {sections.map(s => {
        const selected = current === s.id
        return (
          <button
            key={s.id}
            type="button"
            role="tab"
            id={`settings-tab-${s.id}`}
            aria-selected={selected}
            aria-controls="settings-panel"
            tabIndex={selected ? 0 : -1}
            onClick={() => setSection(s.id)}
            className={cn(
              "flex h-10 shrink-0 items-center rounded-md px-3 text-left text-sm font-medium whitespace-nowrap transition-colors duration-(--dur-fast) pointer-coarse:min-h-11",
              selected
                ? "bg-surface-3 text-foreground"
                : "text-muted-foreground pointer-fine:hover:bg-surface-1 pointer-fine:hover:text-foreground"
            )}
          >
            {t(s.labelKey)}
          </button>
        )
      })}
    </div>
  )
}
