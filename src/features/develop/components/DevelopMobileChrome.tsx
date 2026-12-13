import { useEffect, useState } from "react"
import { useT } from "@/shared/i18n"
import { isEditOpen, isSheetOpen, sheetSectionOf } from "../helpers/mobile-chrome.helpers"
import { useDevelopUiStore } from "../stores/develop-ui.store"
import { useEditorStore } from "../stores/editor.store"
import { AdjustmentPanel, CurveModeBar, CurveOverlay } from "./edit-panel"
import { MobileEditTools, MobileSheet, MobileToolGrid, MobileToolbar } from "./MobileToolbar"

/**
 * Mobile chrome: the panel, the Edit tool row (a scrolling row of tools, Light selected when Edit opens) and the bottom
 * bar over the bottom of the photo (UID §8.2). "All tools" in the sheet's head opens the grid of tools, a second path.
 */
export function DevelopMobileChrome() {
  const t = useT()
  const guiding = useEditorStore(s => s.activeTool === "guided-upright")
  const sheetOpen = useDevelopUiStore(isSheetOpen)
  const editOpen = useDevelopUiStore(isEditOpen)
  const sheetSection = useDevelopUiStore(sheetSectionOf)
  const section = useDevelopUiStore(s => s.mobileSection)
  const editTool = useDevelopUiStore(s => s.mobileEditTool)
  const panelHidden = useDevelopUiStore(s => s.mobilePanelHidden)
  const setMobileChrome = useDevelopUiStore(s => s.setMobileChrome)
  const curveMode = useDevelopUiStore(s => s.mobileCurve)
  const stackHeight = useDevelopUiStore(s => s.mobileStackHeight)
  const [bottomStack, setBottomStack] = useState<HTMLDivElement | null>(null)

  // The stack's height lifts the photo above it (see photoLift); measured, so any panel height works.
  useEffect(() => {
    if (!bottomStack) return
    const root = document.documentElement
    const ro = new ResizeObserver(() => {
      const height = bottomStack.getBoundingClientRect().height
      useDevelopUiStore.getState().setMobileChrome({ mobileStackHeight: height })
      // Toasts and the action pill rise above the whole docked stack, however tall it is.
      root.style.setProperty("--toast-lift", `${height + 8}px`)
    })
    ro.observe(bottomStack)
    return () => {
      ro.disconnect()
      root.style.removeProperty("--toast-lift")
    }
  }, [bottomStack])

  // Fresh each time Develop opens, as when this lived in the page's state.
  useEffect(() => () => useDevelopUiStore.getState().resetMobileChrome(), [])

  /**
   * Opens one Edit tool in the sheet, or the grid of tools ("").
   * @param tool - The tool id, or "" for the grid.
   */
  const pickTool = (tool: string) => {
    // A tool's viewer overlay (Healing's spots) must not outlive its sliders; Healing re-arms from its panel.
    useEditorStore.getState().setActiveTool("none")
    setMobileChrome({ mobileEditTool: tool, mobilePanelHidden: false })
  }

  return (
    <>
      {/* Curve mode (DS GraphEditor): the graph over the photo, and the Curve bar in place of the sheet and bars. */}
      {curveMode ? <CurveOverlay mode={curveMode} bottom={stackHeight} /> : null}
      <div
        ref={setBottomStack}
        className="absolute inset-x-0 bottom-0 z-(--z-sheet) flex flex-col bg-panel md:hidden"
      >
        {curveMode ? (
          <CurveModeBar
            mode={curveMode}
            onModeChange={m => setMobileChrome({ mobileCurve: m })}
            onDone={() => setMobileChrome({ mobileCurve: null })}
          />
        ) : (
          <>
            <MobileSheet
              open={sheetOpen && !panelHidden}
              // Guided Upright needs the whole photo to draw on: the sheet steps aside until Apply or Done.
              hidden={guiding}
              label={t("develop.adjustment-panel.adjustments")}
              scrollKey={sheetSection}
              onClose={() => setMobileChrome({ mobilePanelHidden: true })}
              onBack={editOpen && editTool !== "" ? () => pickTool("") : undefined}
            >
              {sheetSection === "" ? (
                <MobileToolGrid onPick={pickTool} />
              ) : (
                <AdjustmentPanel compact activeSection={sheetSection} />
              )}
            </MobileSheet>
            {editOpen && (
              <MobileEditTools
                active={editTool}
                collapsed={panelHidden}
                onChange={tool => {
                  // Re-tapping the open tool tucks its sliders away (or brings them back).
                  if (tool === editTool && editTool !== "") {
                    useEditorStore.getState().setActiveTool("none")
                    setMobileChrome({ mobilePanelHidden: !panelHidden })
                    return
                  }
                  pickTool(tool)
                }}
              />
            )}
            <MobileToolbar
              activeSection={section}
              onSectionChange={next => setMobileChrome({ mobileSection: next, mobilePanelHidden: false })}
            />
          </>
        )}
      </div>
    </>
  )
}
