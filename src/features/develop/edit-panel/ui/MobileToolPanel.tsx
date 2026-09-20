import { useEffect, useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { useAppStore } from "@shared/store"
import type { ToolType } from "@shared/store"
import { useT, type MessageKey } from "@shared/i18n"
import { panelLabel, renderPanel } from "./panel-registry"

interface Group {
  /** The panel shown at the top level of this bottom-nav section. */
  base: string
  labelKey: MessageKey
  /** Panels reachable as sub-drawers (drill-down) from this section. */
  subs: string[]
}

/**
 * Mobile Develop groups (UID §8.2). The bottom nav has room for seven sections,
 * so the rest of the desktop accordion is reached as sub-drawers here — every
 * desktop feature stays available on mobile, one tap deeper. Keys match the
 * bottom-nav section ids (see MobileToolbar).
 */
const GROUPS: Record<string, Group> = {
  light: { base: "light", labelKey: "develop.panel.light", subs: [] },
  color: { base: "color", labelKey: "common.color", subs: ["colorGrading", "hsl", "lut"] },
  effects: { base: "effects", labelKey: "develop.panel.effects", subs: [] },
  detail: { base: "detail", labelKey: "common.detail", subs: ["optics", "retouch"] },
  masks: { base: "masking", labelKey: "develop.panel.masks", subs: [] },
  presets: { base: "presets", labelKey: "common.presets", subs: ["history"] },
  crop: { base: "crop", labelKey: "develop.panel.crop", subs: ["geometry"] }
}

export function MobileToolPanel({ activeSection }: { activeSection: string }): React.JSX.Element {
  const t = useT()
  const group = GROUPS[activeSection] ?? GROUPS.light
  const [sub, setSub] = useState<string | null>(null)

  // Only Crop auto-runs a viewer tool at the group's top level; everything else
  // starts tool-less and lets its panel (Healing, Guided upright…) opt in.
  const baseTool: ToolType = activeSection === "crop" ? "crop" : "none"

  // A new bottom-nav section resets the drill-down (its own tool was already set
  // by MobileToolbar, so don't touch activeTool here).
  useEffect(() => {
    setSub(null)
  }, [activeSection])

  const openSub = (value: string): void => {
    // Leave the base/previous tool so a sub-drawer's overlay never stacks on it.
    useAppStore.getState().editor.setActiveTool("none")
    setSub(value)
  }

  const goBack = (): void => {
    // Restore the group's base tool (crop) or clear a sub tool (guided-upright,
    // heal/clone/redeye) so its overlay doesn't linger behind the base panel.
    useAppStore.getState().editor.setActiveTool(baseTool)
    setSub(null)
  }

  if (sub) {
    return (
      <div key={sub} className="animate-sub-in flex flex-col gap-2">
        <button
          type="button"
          onClick={goBack}
          className="-ml-1 flex w-fit items-center gap-1 rounded-md py-1 pr-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          {t(group.labelKey)}
        </button>
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{panelLabel(t, sub)}</p>
        {renderPanel(sub, true)}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t(group.labelKey)}</p>
        <div className="mt-2">{renderPanel(group.base, true)}</div>
      </div>
      {group.subs.length > 0 && (
        <div className="flex flex-col gap-0.5 border-t border-panel-border pt-2">
          {group.subs.map(value => (
            <button
              key={value}
              type="button"
              onClick={() => openSub(value)}
              className="flex items-center justify-between rounded-md px-2 py-2.5 text-sm text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {panelLabel(t, value)}
              <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
