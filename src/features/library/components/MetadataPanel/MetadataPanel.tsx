import { useEffect } from "react"
import { PanelRightClose, PanelRightOpen } from "lucide-react"
import { cn } from "@/shared/helpers/cn.helpers"
import { useAppStore } from "@/app/stores"
import type { ImageRecord } from "@/shared/entities/image-record"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Button,
  IconTooltip
} from "@/shared/components/ui"
import { CatalogControls } from "@/shared/components/rating"
import { useCatalogMarks } from "@/shared/services/catalog"
import { ExifSection } from "./ExifSection"
import { FileSection } from "./FileSection"
import { InfoSection } from "./InfoSection"
import { KeywordsSection } from "./KeywordsSection"
import { useT } from "@/shared/i18n"

/** Right metadata panel for Library view (PRD FR-META-004/005). Desktop only. */
export function MetadataPanel() {
  const t = useT()

  const panelOpen = useAppStore(s => s.ui.panelOpen)
  const floating = useAppStore(s => s.ui.rightPanelFloating)
  const setFloating = useAppStore(s => s.ui.setRightPanelFloating)
  const togglePanel = useAppStore(s => s.ui.togglePanel)
  const activeImageId = useAppStore(s => s.catalog.activeImageId)
  const activeImage = useAppStore(s =>
    s.catalog.activeImageId ? s.catalog.images.find(img => img.id === s.catalog.activeImageId) : undefined
  )

  // Escape closes the floating panel (1024–1079 px) unless something inside already used the key.
  useEffect(() => {
    if (!floating) return
    /**
     * Closes on Escape.
     * @param e - The key event.
     */
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) useAppStore.getState().ui.setRightPanelFloating(false)
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [floating])

  // Collapsed from 1080 px: a thin in-flow reopen rail on the right edge — no absolute button floating over the
  // grid. Between 1024 and 1079 px the panel is hidden unless the grid toolbar's toggle floats it over the grid.
  if (!panelOpen && !floating) {
    return (
      <div className="hidden shrink-0 border-l border-panel-border bg-panel wide:block">
        <IconTooltip label={t("metadata.metadata-panel.show-metadata-panel")} side="left">
          <Button
            variant="text"
            size="small"
            label={t("metadata.metadata-panel.show-metadata-panel")}
            className="h-9 w-8 rounded-none"
            onClick={togglePanel}
            icon={<PanelRightOpen aria-hidden className="size-4!" />}
          />
        </IconTooltip>
      </div>
    )
  }

  return (
    <aside
      aria-label={t("metadata.metadata-panel.metadata-panel")}
      className={cn(
        "[view-transition-name:right-panel] hidden w-70 shrink-0 flex-col overflow-hidden border-l border-border bg-surface md:absolute md:inset-y-0 md:right-0 md:z-(--z-panel) md:shadow-e2 wide:static wide:z-auto wide:shadow-none",
        floating ? "md:flex" : "md:hidden",
        panelOpen ? "wide:flex" : "wide:hidden"
      )}
    >
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-panel-border pl-3 pr-1">
        <span className="text-xs font-semibold text-muted-foreground">{t("common.metadata")}</span>
        <IconTooltip label={t("metadata.metadata-panel.hide-metadata-panel")} side="left">
          <Button
            variant="text"
            size="small"
            label={t("metadata.metadata-panel.hide-metadata-panel")}
            className="focus-inset h-7 w-7"
            onClick={() => (floating ? setFloating(false) : togglePanel())}
            icon={<PanelRightClose aria-hidden className="size-4!" />}
          />
        </IconTooltip>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable_both-edges]">
        {!activeImage || !activeImageId ? (
          <p className="p-4 text-xs text-muted-foreground">{t("metadata.metadata-panel.no-image-selected")}</p>
        ) : (
          <PanelBody key={activeImage.id} image={activeImage} />
        )}
      </div>
    </aside>
  )
}

function PanelBody({ image }: Readonly<{ image: ImageRecord }>) {
  const t = useT()
  const marks = useCatalogMarks(image)

  return (
    <Accordion type="multiple" defaultValue={["catalog", "info", "exif", "keywords", "file"]}>
      <AccordionItem value="catalog">
        <AccordionTrigger>{t("common.catalog")}</AccordionTrigger>
        <AccordionContent>
          <CatalogControls image={image} {...marks} />
        </AccordionContent>
      </AccordionItem>

      <AccordionItem value="info">
        <AccordionTrigger>{t("common.info")}</AccordionTrigger>
        <AccordionContent>
          <InfoSection image={image} />
        </AccordionContent>
      </AccordionItem>

      <AccordionItem value="exif">
        <AccordionTrigger>{t("metadata.metadata-panel.exif")}</AccordionTrigger>
        <AccordionContent>
          <ExifSection image={image} />
        </AccordionContent>
      </AccordionItem>

      <AccordionItem value="keywords">
        <AccordionTrigger>{t("common.keywords")}</AccordionTrigger>
        <AccordionContent>
          <KeywordsSection image={image} />
        </AccordionContent>
      </AccordionItem>

      <AccordionItem value="file">
        <AccordionTrigger>{t("common.file")}</AccordionTrigger>
        <AccordionContent>
          <FileSection image={image} />
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  )
}
