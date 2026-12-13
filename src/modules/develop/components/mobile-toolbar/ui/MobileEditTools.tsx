/** Mobile "Edit" tab's tool row (<md; UID §8.2): sits just above the bottom toolbar while the Edit sheet is open. */

import { scrollBehavior } from "@/shared/helpers/motion.helper"
import { useEffect, useRef } from "react"
import { useActiveIndicator } from "../../../hooks/use-active-indicator.hook"
import { useT } from "@/shared/i18n"
import { cn } from "@/shared/helpers/cn.helper"
import { EDIT_TOOLS } from "../../edit-panel"
import type { MobileEditToolsProps } from "@/modules/develop/components/mobile-toolbar/types/mobile-edit-tools.types"

export function MobileEditTools({ active, collapsed = false, onChange }: Readonly<MobileEditToolsProps>) {
  const t = useT()
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  const rowRef = useRef<HTMLDivElement>(null)
  const pill = useActiveIndicator(rowRef, `${active}:${collapsed}`)

  // Nine tools overflow a phone's width: keep the chosen one fully on screen.
  useEffect(() => {
    buttons.current
      .get(active)
      ?.scrollIntoView({ behavior: scrollBehavior(), block: "nearest", inline: "nearest" })
  }, [active])

  return (
    <div
      role="toolbar"
      aria-label={t("common.edit")}
      className="animate-toolrow-in no-scrollbar scroll-fade-x flex h-11 shrink-0 items-center overflow-x-auto border-t border-panel-border/40 md:hidden"
    >
      <div ref={rowRef} className="relative mx-auto flex w-max items-center gap-0.5 px-1">
        {/* One highlight slides to the chosen tool (and fades while its panel is tucked away). */}
        {pill && (
          <span
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute top-1/2 h-11 -translate-y-1/2 rounded-lg bg-surface-hover transition-[left,width,opacity] duration-(--dur-slow) ease-(--ease)",
              collapsed && "opacity-0"
            )}
            style={{ left: pill.left, width: pill.width }}
          />
        )}
        {EDIT_TOOLS.map(tool => {
          const Icon = tool.icon
          const selected = tool.id === active
          return (
            <button
              key={tool.id}
              ref={el => {
                if (el) buttons.current.set(tool.id, el)
                else buttons.current.delete(tool.id)
              }}
              type="button"
              aria-pressed={selected}
              aria-expanded={selected ? !collapsed : undefined}
              onClick={() => onChange(tool.id)}
              className={cn(
                "focus-inset relative z-(--z-sticky) flex h-11 min-w-14 shrink-0 flex-col items-center justify-center gap-1.5 rounded-lg px-3 text-xs leading-none font-medium transition-colors duration-(--dur-base) active:scale-95",
                selected ? "text-foreground" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon
                aria-hidden="true"
                className={cn(
                  "size-4 transition-[scale,color] duration-(--dur-base) ease-out",
                  selected ? "scale-110 text-accent-strong" : "scale-100"
                )}
              />
              {t(tool.labelKey)}
            </button>
          )
        })}
      </div>
    </div>
  )
}
