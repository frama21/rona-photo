/** Develop view (UID §7.2 desktop, §8.2 mobile): viewer + tools + panels. */
import { useEffect, useState } from "react"
import { useAppStore } from "@shared/store"
import { useRenderPipeline } from "../pipeline"
import { ShortcutsHelpDialog } from "@features/shortcuts"
import { DiagnosticsDialog } from "@features/diagnostics"
import { AdjustmentPanel } from "../edit-panel"
import { MobileSheet, MobileToolbar } from "../mobile-toolbar"
import { ExportDialog } from "@features/export"
import { Filmstrip } from "../filmstrip"
import { HistogramWidget } from "../histogram"
import { ImageViewer } from "../viewer"
import { ImportDialog } from "@features/import"
import { DevelopLeftPanel } from "../left-panel"
import { ToolRail } from "../tool-rail"
import { ProjectBanners, StatusBar, TopNavbar } from "@features/shell"
import { SettingsDialog } from "@features/settings"
import { DevelopPhotoContextMenu } from "@features/metadata"
import { EnhancementDialog } from "@features/ai"
import { useEdgeSwipe } from "@shared/lib/use-edge-swipe"
import { Button } from "@shared/ui"
import { useEditingImage } from "../lib/use-editing-image"
import { useT } from "@shared/i18n"

const SHEET_TITLES: Record<string, string> = {
  tools: "Adjustments",
  masks: "Masks",
  presets: "Presets"
}

export function DevelopPage() {
  const t = useT()

  const editingImageId = useAppStore(s => s.editor.editingImageId)
  const image = useEditingImage()
  const panelOpen = useAppStore(s => s.ui.panelOpen)
  const mobileSheet = useAppStore(s => s.ui.mobileBottomSheet)
  const [section, setSection] = useState("light")

  // Single pipeline instance for the whole Develop screen.
  const pipeline = useRenderPipeline(image)

  // Edge swipe from the left opens the sidebar drawer on mobile (UID §8.4).
  useEdgeSwipe(() => {
    if (window.matchMedia("(min-width: 768px)").matches) return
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

  const sheetOpen = mobileSheet === "tools" || mobileSheet === "masks" || mobileSheet === "presets"
  const sheetSection = mobileSheet === "masks" ? "masks" : mobileSheet === "presets" ? "presets" : section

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
    <div className="animate-develop flex min-h-0 flex-1 flex-col">
      <TopNavbar />
      <ProjectBanners />

      <div className="flex min-h-0 flex-1">
        <DevelopLeftPanel />
        <ToolRail />
        <main id="main-content" aria-label={t("common.develop")} className="relative flex min-w-0 flex-1 flex-col">
          <DevelopPhotoContextMenu image={image}>
            <div className="flex min-h-0 flex-1 flex-col">
              <ImageViewer image={image} pipeline={pipeline} />
            </div>
          </DevelopPhotoContextMenu>
          {/* Mobile only (UID §8.2): histogram pinned top-right over the viewer,
              so it stays put while the tool panel below scrolls. */}
          <div className="absolute right-2 top-2 z-20 w-40 md:hidden">
            <HistogramWidget
              compact
              className="border border-panel-border bg-panel/85 shadow-md backdrop-blur-sm"
            />
          </div>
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

      {/* Rendered unconditionally: Filmstrip owns its collapsed state and
          renders the thin "Show filmstrip" bar when hidden — gating it here
          would unmount that bar and strand the user with no way back.
          MobileToolbar below already pads the safe-area inset on <md. */}
      <Filmstrip safeAreaBottom={false} />
      <div className="hidden md:block">
        <StatusBar />
      </div>

      {/* Mobile chrome: the inline tool panel sits above the bottom toolbar and
          pushes the viewer + filmstrip up (no overlay); DOM order is the visual
          order now that the panel is a flex child rather than a fixed sheet. */}
      <MobileSheet
        open={sheetOpen}
        title={SHEET_TITLES[mobileSheet] ?? "Adjustments"}
        onClose={() => {
          const st = useAppStore.getState()
          // Closing the sheet leaves any active viewer tool (crop, guided-upright,
          // heal/clone/redeye) so its overlay never lingers behind a closed sheet.
          if (st.editor.activeTool !== "none") st.editor.setActiveTool("none")
          st.ui.setMobileBottomSheet("none")
        }}
      >
        <AdjustmentPanel compact activeSection={sheetSection} />
      </MobileSheet>
      <MobileToolbar activeSection={section} onSectionChange={setSection} />

      {/* Global dialogs */}
      <ImportDialog />
      <ExportDialog />
      <SettingsDialog />
      <ShortcutsHelpDialog />
      <DiagnosticsDialog />
      <EnhancementDialog />
    </div>
  )
}
