import { useCallback, useEffect, useRef, useState } from "react"
import { Camera, RotateCcw } from "lucide-react"
import { useAppStore } from "@/app/stores"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Button,
  confirmDialog,
  promptDialog,
  toast
} from "@/shared/components/ui"
import { HistogramWidget } from "../../histogram"
import { ToolRail } from "../../ToolRail"
import { commitCrop } from "../../viewer"
import { MobileToolPanel } from "./MobileToolPanel"
import { EDIT_SECTIONS, PANEL_SECTIONS } from "../constants/panel-registry.constants"
import { isToolPanel, panelLabel } from "../helpers/panel-registry.helpers"
import { DesktopSection } from "./DesktopSection"
import { RegistryPanel } from "./RegistryPanel"
import { ResetPanelButton } from "./panels/PanelChrome"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../stores/editor.store"
import { useDevelopUiStore } from "../../../stores/develop-ui.store"
import { scrollBehavior } from "@/shared/helpers/motion.helpers"
import { cn } from "@/shared/helpers/cn.helpers"
import { LOCK_CLASS, LOCKED_CLASS } from "../constants/panel-lock.constants"

function PanelFooter(): React.JSX.Element {
  const t = useT()

  /** Resets every develop setting after a confirmation. */
  const handleResetAll = (): void => {
    void confirmDialog({
      title: t("develop.adjustment-panel.confirm-reset"),
      confirmLabel: t("common.reset"),
      destructive: true
    }).then(ok => ok && useEditorStore.getState().resetAllSettings())
  }

  /** Creates a snapshot with a prompted name. */
  const handleSnapshot = async (): Promise<void> => {
    const label = t("develop.adjustment-panel.snapshot-name")
    const name = await promptDialog({
      title: label,
      label,
      confirmLabel: t("develop.adjustment-panel.snapshot-save")
    })
    if (!name) return
    useEditorStore.getState().createSnapshot(name)
    toast({ type: "success", title: t("develop.adjustment-panel.snapshot-created", { name }) })
  }

  return (
    <div className="flex shrink-0 gap-2 border-t border-panel-border bg-panel p-2">
      <Button
        variant="outlined"
        size="small"
        className="h-7 flex-1 text-xs text-status-error hover:text-status-error"
        onClick={handleResetAll}
      >
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        {t("develop.adjustment-panel.reset-all")}
      </Button>
      <Button variant="outlined" size="small" className="h-7 flex-1 text-xs" onClick={handleSnapshot}>
        <Camera className="h-3.5 w-3.5" aria-hidden="true" />
        {t("develop.adjustment-panel.snapshot")}
      </Button>
    </div>
  )
}

export function AdjustmentPanel(
  props: Readonly<{ compact?: boolean; activeSection?: string }>
): React.JSX.Element {
  const t = useT()

  const { compact, activeSection } = props
  const openPanels = useAppStore(s => s.ui.openPanels)
  const setOpenPanels = useAppStore(s => s.ui.setOpenPanels)
  // A cold RAW shows its camera preview view-only until the half-size decode lands (ADR-0050): the panel is locked
  // (design system: PanelSection "Terkunci sementara" — inert, dimmed to 0.5, fade, no extra chrome).
  const viewOnly = useDevelopUiStore(s => s.rawPreview === "jpeg")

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
    // The phone's sheet arms the crop tool from its own toolbar; this accordion is not on screen there, so its
    // "no section open" state must not commit and disarm the tool the toolbar has just armed.
    if (compact) return
    geometryOpenRef.current = false
    setGeometryOpen(false)
    if (openValue === "crop") {
      if (useEditorStore.getState().activeTool !== "crop") {
        useEditorStore.getState().setActiveTool("crop")
      }
    } else if (useEditorStore.getState().activeTool === "crop") {
      commitCrop()
    }
  }, [openValue, compact])

  // The reverse direction: Enter/Escape inside the crop overlay (or the R
  // shortcut from elsewhere) change activeTool directly, so mirror it back
  // onto the accordion rather than leaving the panel open on a dead tool.
  // `activeTool` only sets up *when* this re-runs — the effect re-reads both
  // values fresh via getState() rather than trusting this render's closure,
  // since on mount (or right after the effect above just fired in the same
  // commit) that closure can still be one tick stale and race the two
  // effects into a spurious open→close→reopen commit loop.
  const activeTool = useEditorStore(s => s.activeTool)
  const prevToolRef = useRef(activeTool)
  // Geometry sits in the Crop panel on desktop. Opening it commits the crop (as switching sections did before);
  // closing it re-arms the crop grid, since the open Crop panel means "crop tool on".
  const [geometryOpen, setGeometryOpen] = useState(false)
  const geometryOpenRef = useRef(false)
  /**
   * Opens or closes the Geometry section inside the Crop panel.
   * @param value - The accordion value ("geometry" or "").
   */
  const toggleGeometry = (value: string): void => {
    const open = value === "geometry"
    geometryOpenRef.current = open
    setGeometryOpen(open)
    const editor = useEditorStore.getState()
    if (open && editor.activeTool === "crop") commitCrop()
    else if (!open && editor.activeTool !== "crop") editor.setActiveTool("crop")
  }
  useEffect(() => {
    const state = useAppStore.getState()
    const tool = useEditorStore.getState().activeTool
    const leftCrop = prevToolRef.current === "crop"
    prevToolRef.current = tool
    const currentOpen = state.ui.openPanels[0] ?? ""
    if (tool === "crop" && currentOpen !== "crop") {
      setOpenPanels(["crop"])
      // Only leaving the crop tool closes the panel, and not when Geometry (inside the Crop panel) took over.
    } else if (tool !== "crop" && leftCrop && !geometryOpenRef.current && currentOpen === "crop") {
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
      el.scrollIntoView({ block: "nearest", behavior: scrollBehavior() })
    }, 220)
    return () => {
      window.clearTimeout(timer)
    }
  }, [openValue])

  if (compact) {
    // Mobile: a grouped, drill-down navigator that exposes every panel (the
    // histogram lives pinned top-right over the viewer, not here).
    return (
      <div className={cn("p-3", LOCK_CLASS, viewOnly && LOCKED_CLASS)} inert={viewOnly}>
        {/* Keyed by section: switching tools replays the fade instead of swapping silently. */}
        <div key={activeSection ?? "light"} className="animate-tab-in">
          <MobileToolPanel activeSection={activeSection ?? "light"} />
        </div>
      </div>
    )
  }

  const toolPanel = isToolPanel(openValue) ? openValue : null

  return (
    <aside
      className={cn(
        "[view-transition-name:right-panel] flex w-70 shrink-0 flex-col border-l border-border bg-surface",
        LOCK_CLASS,
        viewOnly && LOCKED_CLASS
      )}
      inert={viewOnly}
      aria-label={t("develop.adjustment-panel.adjustments")}
    >
      <div className="shrink-0 border-b border-border">
        <HistogramWidget bleed />
      </div>
      <ToolRail />
      <div className="min-h-0 flex-1 overflow-y-auto pt-1 [scrollbar-gutter:stable_both-edges]">
        {/* Keyed by tool (Edit, Crop, Masking, Presets…): changing tool fades the new content in; opening an Edit section does not. */}
        <div key={toolPanel ?? "edit"} className="animate-tab-in">
          {toolPanel ? (
            // A tool opened from the rail replaces the edit sections; the rail's Edit button returns to them.
            <section aria-label={panelLabel(t, toolPanel)}>
              <div className="flex h-10 items-center gap-1 border-b border-panel-border px-4">
                <h2 className="flex-1 text-sm font-medium">{panelLabel(t, toolPanel)}</h2>
                {toolPanel === "crop" ? <ResetPanelButton panel="crop" /> : null}
              </div>
              <div className="px-4 py-2">
                <RegistryPanel value={toolPanel} compact={false} />
                {toolPanel === "crop" ? (
                  <Accordion
                    type="single"
                    collapsible
                    value={geometryOpen ? "geometry" : ""}
                    onValueChange={toggleGeometry}
                    className="-mx-4"
                  >
                    <AccordionItem value="geometry" className="border-b-0">
                      <AccordionTrigger>{panelLabel(t, "geometry")}</AccordionTrigger>
                      <AccordionContent>
                        <RegistryPanel value="geometry" compact={false} />
                      </AccordionContent>
                    </AccordionItem>
                  </Accordion>
                ) : null}
              </div>
            </section>
          ) : (
            <Accordion
              type="single"
              collapsible
              value={(EDIT_SECTIONS as readonly string[]).includes(openValue) ? openValue : ""}
              onValueChange={handleValueChange}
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
      </div>
      <PanelFooter />
    </aside>
  )
}
