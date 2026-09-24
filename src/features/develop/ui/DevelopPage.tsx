/** Develop view (UID §7.2 desktop, §8.2 mobile): viewer + tools + panels. */
import { useEffect, useState } from "react"
import { DESKTOP_QUERY } from "@shared/config/breakpoints"
import { useAppStore } from "@shared/store"
import { useRenderPipeline } from "../pipeline"
import { ShortcutsHelpDialog } from "@features/shortcuts"
import { DiagnosticsDialog } from "@features/diagnostics"
import { AdjustmentPanel } from "../edit-panel"
import { MobileEditTools, MobileSheet, MobileToolbar } from "../mobile-toolbar"
import { ExportDialog } from "@features/export"
import { Filmstrip } from "../filmstrip"
import { HistogramWidget } from "../histogram"
import { ImageViewer, RetouchHint } from "../viewer"
import { ImportDialog } from "@features/import"
import { DevelopLeftPanel } from "../left-panel"
import { ToolRail } from "../tool-rail"
import { ProjectBanners, StatusBar, TopNavbar } from "@features/shell"
import { SettingsDialog } from "@features/settings"
import { DevelopPhotoContextMenu, PhotoInfo } from "@features/metadata"
import { EnhancementDialog } from "@features/ai"
import { useEdgeSwipe } from "@shared/lib/use-edge-swipe"
import { Button, Dialog, DialogContent, DialogHeader, DialogTitle } from "@shared/ui"
import { useEditingImage } from "../lib/use-editing-image"
import { useT } from "@shared/i18n"

export function DevelopPage() {
  const t = useT()

  const editingImageId = useAppStore(s => s.editor.editingImageId)
  const guiding = useAppStore(s => s.editor.activeTool === "guided-upright")
  const image = useEditingImage()
  const panelOpen = useAppStore(s => s.ui.panelOpen)
  const mobileSheet = useAppStore(s => s.ui.mobileBottomSheet)
  const mobilePhotoInfoOpen = useAppStore(s => s.ui.mobilePhotoInfoOpen)
  const setMobilePhotoInfoOpen = useAppStore(s => s.ui.setMobilePhotoInfoOpen)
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

  // Auto-open the library's active image when nothing is being edited.
  useEffect(() => {
    if (editingImageId) return
    const st = useAppStore.getState()
    const fallback = st.catalog.activeImageId ?? st.catalog.images[0]?.id
    if (fallback) st.editor.openInEditor(fallback)
  }, [editingImageId])

  // Mobile: while a panel is open the photo moves to centre in the part of the screen the glass stack leaves visible,
  // shrinking only when it would not fit there (a portrait photo), and returns when the panel closes. Measured, so any
  // panel height works; overlays read their positions from getBoundingClientRect, so they follow the transform.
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
  const panelUp = sheetOpen && !panelHidden && stackHeight > 0 && !window.matchMedia(DESKTOP_QUERY).matches
  const { width: outW, height: outH } = pipeline.outputSize
  const viewW = typeof window === "undefined" ? 0 : window.innerWidth
  const viewH = typeof window === "undefined" ? 0 : window.innerHeight
  // The photo as the viewer fits it into the whole screen, and the room left between the navbar and the stack.
  const photoH = outW > 0 && outH > 0 ? Math.min(viewH, (viewW * outH) / outW) : viewH
  const roomH = Math.max(0, viewH - navHeight - stackHeight)
  const photoScale = panelUp && photoH > roomH ? Math.max(0.3, (roomH * 0.98) / photoH) : 1
  const lift = panelUp ? Math.max(0, (stackHeight - navHeight) / 2) : 0

  if (!image) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <TopNavbar />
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
        <StatusBar />
      </div>
    )
  }

  return (
    // Mobile (UID §8.2): the photo fills the whole screen; the navbar and the tool chrome float over it
    // (transparent navbar, glass bottom stack) instead of squeezing it. Desktop keeps the stacked layout.
    <div className="animate-develop relative flex min-h-0 flex-1 flex-col">
      <TopNavbar />
      {/* Below the floating mobile navbar; `empty:hidden` so no gap when there is no banner. */}
      <div className="pt-[calc(3.5rem+env(safe-area-inset-top))] empty:hidden md:pt-0">
        <ProjectBanners />
      </div>

      <div className="flex min-h-0 flex-1">
        <DevelopLeftPanel />
        <ToolRail />
        <main
          id="main-content"
          aria-label={t("common.develop")}
          className="relative flex min-w-0 flex-1 flex-col transition-transform duration-(--dur-slow) ease-out motion-reduce:transition-none"
          style={lift || photoScale < 1 ? { transform: `translateY(${-lift}px) scale(${photoScale})` } : undefined}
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
      <div className="hidden md:block">
        <StatusBar />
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
              useAppStore.getState().editor.setActiveTool("none")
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

      {/* Global dialogs */}
      <ImportDialog />
      <ExportDialog />
      <SettingsDialog />
      <ShortcutsHelpDialog />
      <DiagnosticsDialog />
      <EnhancementDialog />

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
    </div>
  )
}
