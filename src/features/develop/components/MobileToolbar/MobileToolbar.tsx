/** Mobile Develop bottom toolbar (<md; UID §8.2): horizontal tool sections. */

import { useRef } from "react"
import { useT } from "@/shared/i18n"
import { cn } from "@/shared/helpers"
import { useDevelopUiStore, useEditorStore } from "../../stores"
import { useActiveIndicator, useCloseSheetOnBack } from "../../hooks"
import type { MobileToolbarProps, SectionDef } from "@/features/develop/components/MobileToolbar/types"
import { SECTIONS } from "@/features/develop/components/MobileToolbar/constants"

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

  // The design guide's RONA ActionBar (the 14 November look): one centred group, a single highlight that slides to the
  // open section. With a panel open the names fade and the buttons shrink to icon squares, to leave room for the
  // photo; height, width and the fade share one duration, so the bar changes as a single motion.
  const iconOnly = sheet !== "none"
  const rowRef = useRef<HTMLDivElement>(null)
  const pill = useActiveIndicator(rowRef, `${sheet}:${activeSection}`)

  return (
    <div
      className={cn(
        "no-scrollbar flex shrink-0 items-center overflow-x-auto border-t border-panel-border/40 pb-[env(safe-area-inset-bottom)] md:hidden",
        iconOnly ? "h-[calc(2.5rem+env(safe-area-inset-bottom))]" : "h-[calc(3rem+env(safe-area-inset-bottom))]"
      )}
    >
      <div ref={rowRef} className="relative mx-auto flex w-max items-center gap-1 px-2">
        {pill && (
          <span
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute top-1/2 -translate-y-1/2 rounded-lg bg-surface-hover transition-[left,width,height] duration-(--dur-slow) ease-(--ease)",
              iconOnly ? "h-9" : "h-11"
            )}
            style={{ left: pill.left, width: pill.width }}
          />
        )}
        {SECTIONS.map(section => {
          const Icon = section.icon
          const active = isActive(section)
          return (
            <button
              key={section.id}
              type="button"
              aria-label={t(section.labelKey)}
              aria-pressed={active}
              title={iconOnly ? t(section.labelKey) : undefined}
              onClick={() => activate(section)}
              className={cn(
                "focus-inset relative z-(--z-sticky) flex shrink-0 flex-col items-center justify-center rounded-lg text-xs font-medium transition-colors duration-(--dur-base) ease-(--ease)",
                iconOnly ? "size-9" : "h-11 w-14",
                active ? "text-foreground" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span
                className={cn(
                  // The name fades; its height and margin change at once (never animated), so the stack grows in one step.
                  "overflow-hidden whitespace-nowrap leading-none transition-opacity duration-(--dur-base) ease-(--ease)",
                  iconOnly ? "mt-0 max-h-0 opacity-0" : "mt-1 max-h-4 opacity-100"
                )}
              >
                {t(section.labelKey)}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
