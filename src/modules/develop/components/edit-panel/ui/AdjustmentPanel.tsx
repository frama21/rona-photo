import { useCallback, useEffect, useRef } from "react"
import { Camera, ChevronLeft, RotateCcw } from "lucide-react"
import { useAppStore } from "@/app/stores"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Button,
  toast
} from "@/shared/components/ui"
import { HistogramWidget } from "../../histogram"
import { ToolRail } from "../../tool-rail"
import { commitCrop } from "../../viewer"
import { MobileToolPanel } from "./MobileToolPanel"
import { EDIT_SECTIONS, PANEL_SECTIONS } from "../constants/panel-registry.constant"
import { isToolPanel, panelLabel } from "../helpers/panel-registry.helper"
import { DesktopSection } from "./DesktopSection"
import { RegistryPanel } from "./RegistryPanel"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../stores/editor.store"

function PanelFooter(): React.JSX.Element {
  const t = useT()

  /** Resets every develop setting after a confirmation. */
  const handleResetAll = (): void => {
    if (window.confirm(t("develop.adjustment-panel.confirm-reset"))) {
      useEditorStore.getState().resetAllSettings()
    }
  }

  /** Creates a snapshot with a prompted name. */
  const handleSnapshot = (): void => {
    const name = window.prompt(t("develop.adjustment-panel.snapshot-name"))
    if (!name || !name.trim()) return
    useEditorStore.getState().createSnapshot(name.trim())
    toast({ type: "success", title: t("develop.adjustment-panel.snapshot-created", { name: name.trim() }) })
  }

  return (
    <div className="flex shrink-0 gap-2 border-t border-panel-border bg-panel p-2">
      <Button
        variant="outline"
        size="sm"
        className="h-7 flex-1 text-xs text-status-error hover:text-status-error"
        onClick={handleResetAll}
      >
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        {t("develop.adjustment-panel.reset-all")}
      </Button>
      <Button variant="outline" size="sm" className="h-7 flex-1 text-xs" onClick={handleSnapshot}>
        <Camera className="h-3.5 w-3.5" aria-hidden="true" />
        {t("develop.adjustment-panel.snapshot")}
      </Button>
    </div>
  )
}

export function AdjustmentPanel(props: { compact?: boolean; activeSection?: string }): React.JSX.Element {
  const t = useT()

  const { compact, activeSection } = props
  const openPanels = useAppStore(s => s.ui.openPanels)
  const setOpenPanels = useAppStore(s => s.ui.setOpenPanels)

  // Single-open accordion: openPanels holds 0..1 entries (older persisted state
  // may hold more, so read the first and normalize on the next change).
  const openValue = openPanels[0] ?? ""
  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({})
  /** Section the user just opened; only that one is scrolled into view. */
  const pendingScrollRef = useRef<string | null>(null)

  const handleValueChange = useCallback(
    (next: string): void => {
      pendingScrollRef.current = next === "" ? null : next
      setOpenPanels(next === "" ? [] : [next])
    },
    [setOpenPanels]
  )

  // Crop is a live viewer tool, not just a settings panel: opening its section
  // should immediately arm the on-canvas grid, and leaving it (collapse,
  // switch panel) should commit + disarm — like clicking "Done" used to.
  useEffect(() => {
    if (openValue === "crop") {
      if (useEditorStore.getState().activeTool !== "crop") {
        useEditorStore.getState().setActiveTool("crop")
      }
    } else if (useEditorStore.getState().activeTool === "crop") {
      commitCrop()
    }
  }, [openValue])

  // The reverse direction: Enter/Escape inside the crop overlay (or the R
  // shortcut from elsewhere) change activeTool directly, so mirror it back
  // onto the accordion rather than leaving the panel open on a dead tool.
  // `activeTool` only sets up *when* this re-runs — the effect re-reads both
  // values fresh via getState() rather than trusting this render's closure,
  // since on mount (or right after the effect above just fired in the same
  // commit) that closure can still be one tick stale and race the two
  // effects into a spurious open→close→reopen commit loop.
  const activeTool = useEditorStore(s => s.activeTool)
  useEffect(() => {
    const state = useAppStore.getState()
    const tool = useEditorStore.getState().activeTool
    const currentOpen = state.ui.openPanels[0] ?? ""
    if (tool === "crop" && currentOpen !== "crop") {
      setOpenPanels(["crop"])
    } else if (tool !== "crop" && currentOpen === "crop") {
      setOpenPanels([])
    }
  }, [activeTool, setOpenPanels])

  // Reveal a newly opened section. Guarded by pendingScrollRef so this never
  // fires on unrelated re-renders (rehydrate, histogram updates) and never
  // fights the user's own scrolling.
  useEffect(() => {
    const target = pendingScrollRef.current
    if (target === null || target !== openValue) return undefined
    pendingScrollRef.current = null
    const el = itemRefs.current[target]
    if (!el) return undefined
    // Wait out the accordion open animation so the measured height is final.
    const timer = window.setTimeout(() => {
      el.scrollIntoView({ block: "nearest" })
    }, 220)
    return () => {
      window.clearTimeout(timer)
    }
  }, [openValue])

  if (compact) {
    // Mobile: a grouped, drill-down navigator that exposes every panel (the
    // histogram lives pinned top-right over the viewer, not here).
    return (
      <div className="p-3">
        <MobileToolPanel activeSection={activeSection ?? "light"} />
      </div>
    )
  }

  const toolPanel = isToolPanel(openValue) ? openValue : null

  return (
    <aside
      className="flex w-80 shrink-0 flex-col border-l border-panel-border bg-panel"
      aria-label={t("develop.adjustment-panel.adjustments")}
    >
      <div className="shrink-0 border-b border-panel-border p-3">
        <HistogramWidget />
      </div>
      <ToolRail />
      <div className="min-h-0 flex-1 overflow-y-auto">
        {toolPanel ? (
          // A tool opened from the rail replaces the edit sections; "Edit" returns to them.
          <section aria-label={panelLabel(t, toolPanel)}>
            <div className="flex items-center gap-1 border-b border-panel-border px-2 py-1.5">
              <Button
                variant="ghost"
                size="sm"
                className="h-7 gap-1 px-1.5 text-xs"
                onClick={() => handleValueChange("light")}
              >
                <ChevronLeft aria-hidden="true" />
                {t("common.edit")}
              </Button>
              <h2 className="text-xs font-medium uppercase tracking-wide">{panelLabel(t, toolPanel)}</h2>
            </div>
            <div className="px-3 py-2">
              <RegistryPanel value={toolPanel} compact={false} />
            </div>
          </section>
        ) : (
          <Accordion
            type="single"
            collapsible
            value={(EDIT_SECTIONS as readonly string[]).includes(openValue) ? openValue : ""}
            onValueChange={handleValueChange}
            className="px-3"
          >
            {PANEL_SECTIONS.filter(section => (EDIT_SECTIONS as readonly string[]).includes(section.value)).map(
              section => (
                <AccordionItem
                  key={section.value}
                  value={section.value}
                  ref={el => {
                    itemRefs.current[section.value] = el
                  }}
                >
                  <AccordionTrigger>{t(section.labelKey)}</AccordionTrigger>
                  <AccordionContent>
                    <DesktopSection value={section.value} />
                  </AccordionContent>
                </AccordionItem>
              )
            )}
          </Accordion>
        )}
      </div>
      <PanelFooter />
    </aside>
  )
}
