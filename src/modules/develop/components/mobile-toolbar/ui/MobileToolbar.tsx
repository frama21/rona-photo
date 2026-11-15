/** Mobile Develop bottom toolbar (<md; UID §8.2): horizontal tool sections. */

import { useT } from "@/shared/i18n"
import { cn } from "@/shared/helpers/cn.helper"
import { useDevelopUiStore } from "../../../stores/develop-ui.store"
import { useCloseSheetOnBack } from "../../../hooks/use-close-sheet-on-back.hook"
import { useEditorStore } from "../../../stores/editor.store"
import type {
  MobileToolbarProps,
  SectionDef
} from "@/modules/develop/components/mobile-toolbar/types/mobile-toolbar.types"
import { SECTIONS } from "@/modules/develop/components/mobile-toolbar/constants/mobile-toolbar.constant"

export function MobileToolbar({ activeSection, onSectionChange }: Readonly<MobileToolbarProps>) {
  const t = useT()
  const sheet = useDevelopUiStore(s => s.mobileBottomSheet)
  useCloseSheetOnBack()

  /**
   * Whether a bottom-bar section is the open one.
   * @param section - The section.
   * @returns True when it is.
   */
  const isActive = (section: SectionDef) =>
    sheet !== "none" && section.sheet === sheet && (section.sheet !== "tools" || activeSection === section.id)

  /**
   * Opens a section's panel, or closes it when it is already open.
   * @param section - The section.
   */
  const activate = (section: SectionDef) => {
    // Re-tapping the active section closes the panel — and exits the crop tool
    // so its viewer overlay doesn't linger after the sheet is gone.
    if (isActive(section)) {
      useDevelopUiStore.getState().setMobileBottomSheet("none")
      useEditorStore.getState().setActiveTool("none")
      // Still report it, so the page resets per-open state (e.g. tucked-away Edit sliders) for the next open.
      onSectionChange(section.id)
      return
    }
    onSectionChange(section.id)
    // Only Crop drives a viewer tool; switching to any other section clears it,
    // so the crop overlay never survives a section change.
    useEditorStore.getState().setActiveTool(section.id === "crop" ? "crop" : "none")
    useDevelopUiStore.getState().setMobileBottomSheet(section.sheet)
  }

  // The action bar (design guide, ActionBar): 56 px plus the safe area, `surface-1`, a line on top, no blur. Four
  // equal actions, each a 20 px icon over a 12 px label that is always shown; the open one is `accent-strong`.
  return (
    <div className="flex h-[calc(3.5rem+env(safe-area-inset-bottom))] shrink-0 items-stretch border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
      {SECTIONS.map(section => {
        const Icon = section.icon
        const active = isActive(section)
        return (
          <button
            key={section.id}
            type="button"
            aria-label={t(section.labelKey)}
            aria-pressed={active}
            onClick={() => activate(section)}
            className={cn(
              "focus-inset flex min-h-11 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors duration-(--dur-base) ease-(--ease)",
              active ? "text-accent-strong" : "text-muted-foreground active:text-foreground"
            )}
          >
            <Icon className="size-5 shrink-0" aria-hidden="true" />
            <span className="leading-none">{t(section.labelKey)}</span>
          </button>
        )
      })}
    </div>
  )
}
