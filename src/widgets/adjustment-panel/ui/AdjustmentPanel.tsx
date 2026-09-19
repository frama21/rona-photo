import { useCallback, useEffect, useRef } from "react"
import { Camera, RotateCcw } from "lucide-react"
import { useAppStore } from "@shared/store"
import type { HistogramData } from "@features/image-processing"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger, Button, toast } from "@shared/ui"
import { HistogramWidget } from "@widgets/histogram"
import { commitCrop } from "@widgets/image-viewer/ui/CropOverlay"
import { MobileToolPanel } from "./MobileToolPanel"
import { PANEL_SECTIONS } from "./panel-registry"

function PanelFooter(): React.JSX.Element {
  const handleResetAll = (): void => {
    if (window.confirm("Reset all settings for this photo?")) {
      useAppStore.getState().editor.resetAllSettings()
    }
  }

  const handleSnapshot = (): void => {
    const name = window.prompt("Snapshot name")
    if (!name || !name.trim()) return
    useAppStore.getState().editor.createSnapshot(name.trim())
    toast({ type: "success", title: `Snapshot "${name.trim()}" created` })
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
        Reset All
      </Button>
      <Button variant="outline" size="sm" className="h-7 flex-1 text-xs" onClick={handleSnapshot}>
        <Camera className="h-3.5 w-3.5" aria-hidden="true" />
        Snapshot
      </Button>
    </div>
  )
}

export function AdjustmentPanel(props: {
  histogram: HistogramData | null
  compact?: boolean
  activeSection?: string
}): React.JSX.Element {
  const { histogram, compact, activeSection } = props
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
      if (useAppStore.getState().editor.activeTool !== "crop") {
        useAppStore.getState().editor.setActiveTool("crop")
      }
    } else if (useAppStore.getState().editor.activeTool === "crop") {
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
  const activeTool = useAppStore(s => s.editor.activeTool)
  useEffect(() => {
    const state = useAppStore.getState()
    const tool = state.editor.activeTool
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

  return (
    <aside className="flex w-80 shrink-0 flex-col border-l border-panel-border bg-panel" aria-label="Adjustments">
      <div className="shrink-0 border-b border-panel-border p-3">
        <HistogramWidget data={histogram} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Accordion type="single" collapsible value={openValue} onValueChange={handleValueChange} className="px-3">
          {/* History (+ snapshots) live in the desktop left panel now, not here. */}
          {PANEL_SECTIONS.filter(section => section.value !== "history").map(section => (
            <AccordionItem
              key={section.value}
              value={section.value}
              ref={el => {
                itemRefs.current[section.value] = el
              }}
            >
              <AccordionTrigger>{section.label}</AccordionTrigger>
              <AccordionContent>{section.render(false)}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
      <PanelFooter />
    </aside>
  )
}
