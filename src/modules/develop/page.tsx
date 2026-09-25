/** Develop view (UID §7.2 desktop, §8.2 mobile): viewer + tools + panels. */
import { useEffect, useState } from "react"
import { DESKTOP_QUERY } from "@/app/config/breakpoints.config"
import { useAppStore } from "@/app/stores"
import { useRenderPipeline } from "./pipeline"
import { AdjustmentPanel } from "./components/edit-panel"
import { MobileEditTools, MobileSheet, MobileToolbar } from "./components/mobile-toolbar"
import { Filmstrip } from "./components/filmstrip"
import { HistogramWidget } from "./components/histogram"
import { ImageViewer, RetouchHint } from "./components/viewer"
import { DevelopLeftPanel } from "./components/left-panel"
import { ToolRail } from "./components/tool-rail"
import { DevelopPhotoContextMenu, PhotoInfo } from "@/modules/develop/components/photo-info"
import { useEdgeSwipe } from "@/shared/hooks/use-edge-swipe.hook"
import { Button, Dialog, DialogContent, DialogHeader, DialogTitle } from "@/shared/components/ui"
import { useEditingImage } from "./hooks/use-editing-image.hook"
import { useT } from "@/shared/i18n"
import { useDevelopUiStore } from "./stores/develop-ui.store"
import { useEditorStore } from "./stores/editor.store"
import { useFollowActiveImage } from "./hooks/use-follow-active-image.hook"
import { useEditorEvents } from "./hooks/use-editor-events.hook"
import { useDevelopShortcuts } from "./hooks/use-develop-shortcuts.hook"

export function DevelopPage() {
  const t = useT()

  const guiding = useEditorStore(s => s.activeTool === "guided-upright")
  const image = useEditingImage()
  const panelOpen = useAppStore(s => s.ui.panelOpen)
  const mobileSheet = useDevelopUiStore(s => s.mobileBottomSheet)
  const mobilePhotoInfoOpen = useDevelopUiStore(s => s.mobilePhotoInfoOpen)
  const setMobilePhotoInfoOpen = useDevelopUiStore(s => s.setMobilePhotoInfoOpen)
  /** Mobile bottom-nav tab (edit | masks | presets | crop) and, inside Edit, the chosen tool. */
  const [section, setSection] = useState("edit")
  const [editTool, setEditTool] = useState("light")
  /** Re-tapping the active Edit tool tucks its sliders away (the tool row stays); tapping it again brings them back. */
  const [panelHidden, setPanelHidden] = useState(false)

  // Single pipeline instance for the whole Develop screen.
  const pipeline = useRenderPipeline(image)

  // Edge swipe from the left opens the sidebar drawer on mobile (UID §8.4).
  useEdgeSwipe(() => {
    if (window.matchMedia(DESKTOP_QUERY).matches) return
    const { ui } = useAppStore.getState()
    if (!ui.sidebarOpen) ui.toggleSidebar()
  })

  // Open the active photo, keep up with catalog changes, and take the editor shortcuts.
  useFollowActiveImage()
  useEditorEvents()
  useDevelopShortcuts()

  // Mobile: while a panel is open the photo slides up to centre in the part of the screen the glass stack leaves
  // visible (still full size — only a pinch zooms), and back down when it closes. Measured, so any panel height works.
  const [bottomStack, setBottomStack] = useState<HTMLDivElement | null>(null)
  const [stackHeight, setStackHeight] = useState(0)
  useEffect(() => {
    if (!bottomStack) return
    const ro = new ResizeObserver(() => setStackHeight(bottomStack.getBoundingClientRect().height))
    ro.observe(bottomStack)
    return () => ro.disconnect()
  }, [bottomStack])

  const sheetOpen = mobileSheet === "tools" || mobileSheet === "masks" || mobileSheet === "presets"
  const editOpen = mobileSheet === "tools" && section === "edit"
  const sheetSection =
    mobileSheet === "masks" ? "masks" : mobileSheet === "presets" ? "presets" : editOpen ? editTool : section

  const navHeight = typeof document === "undefined" ? 0 : (document.querySelector("header")?.offsetHeight ?? 0)
  const lift =
    sheetOpen && !panelHidden && stackHeight > 0 && !window.matchMedia(DESKTOP_QUERY).matches
      ? Math.max(0, (stackHeight - navHeight) / 2)
      : 0

  if (!image) {
    return (
      <main
        id="main-content"
        aria-label={t("common.develop")}
        className="flex flex-1 flex-col items-center justify-center gap-3 bg-canvas"
      >
        <p className="text-sm text-muted-foreground">{t("develop.develop-page.no-image-selected-for")}</p>
        <Button onClick={() => useAppStore.getState().ui.setView("library")}>
          {t("develop.develop-page.back-to-library")}
        </Button>
      </main>
    )
  }

  return (
    // The navbar, banners and status bar come from AppShell (app/router/layouts); this is the page between them.
    <>
      <div className="flex min-h-0 flex-1">
        <DevelopLeftPanel />
        <ToolRail />
        <main
          id="main-content"
          aria-label={t("common.develop")}
          className="relative flex min-w-0 flex-1 flex-col transition-transform duration-(--dur-slow) ease-out motion-reduce:transition-none"
          style={lift ? { transform: `translateY(${-lift}px)` } : undefined}
        >
          <DevelopPhotoContextMenu image={image}>
            <div className="flex min-h-0 flex-1 flex-col">
              <ImageViewer image={image} pipeline={pipeline} />
            </div>
          </DevelopPhotoContextMenu>
        </main>
        {/* md:flex (not md:block) so the aside stretches to the row height; as a
            block child it sized to content and its flex-1 scroll area could never
            overflow. Width/border/background live on the aside itself. */}
        {panelOpen && (
          <div className="hidden min-h-0 shrink-0 md:flex">
            <AdjustmentPanel />
          </div>
        )}
      </div>

      {/* Desktop only: mobile hides the filmstrip entirely (UID §8.2);
          MobileToolbar below already pads the safe-area inset on <md. */}
      <div className="hidden md:block">
        <Filmstrip safeAreaBottom={false} />
      </div>

      {/* Mobile chrome: one frosted (matte) glass stack floating over the bottom of the photo - panel, Edit tool
          row, bottom bar - with no header or close button (the tabs and tools toggle it, UID §8.2). The backdrop is
          dimmed and heavily blurred, not saturated, so the controls stay readable over a very bright photo. */}
      <div
        ref={setBottomStack}
        className="absolute inset-x-0 bottom-0 z-30 flex flex-col bg-panel/75 backdrop-blur-2xl backdrop-brightness-50 md:hidden"
      >
        <MobileSheet
          open={sheetOpen && !panelHidden}
          // Guided Upright needs the whole photo to draw on: the sheet steps aside until Apply or Done.
          hidden={guiding}
          label={t("develop.adjustment-panel.adjustments")}
          scrollKey={sheetSection}
        >
          <AdjustmentPanel compact activeSection={sheetSection} />
        </MobileSheet>
        {editOpen && (
          <MobileEditTools
            active={editTool}
            collapsed={panelHidden}
            onChange={tool => {
              // A tool's viewer overlay (Healing's spots) must not outlive its sliders; Healing re-arms from its panel.
              useEditorStore.getState().setActiveTool("none")
              if (tool === editTool) {
                setPanelHidden(hidden => !hidden)
                return
              }
              setEditTool(tool)
              setPanelHidden(false)
            }}
          />
        )}
        <MobileToolbar
          activeSection={section}
          onSectionChange={next => {
            setSection(next)
            setPanelHidden(false)
          }}
        />
      </div>

      <RetouchHint />

      {/* Mobile only: "i" navbar button opens photo EXIF info + histogram (UID §8.2). */}
      <Dialog open={mobilePhotoInfoOpen} onOpenChange={setMobilePhotoInfoOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("common.info")}</DialogTitle>
          </DialogHeader>
          <HistogramWidget />
          <PhotoInfo image={image} />
        </DialogContent>
      </Dialog>
    </>
  )
}
