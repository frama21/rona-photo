import { PanelRightClose, PanelRightOpen } from "lucide-react"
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
import { ExifSection } from "./ExifSection"
import { FileSection } from "./FileSection"
import { InfoSection } from "./InfoSection"
import { KeywordsSection } from "./KeywordsSection"
import { useT } from "@/shared/i18n"

/** Right metadata panel for Library view (PRD FR-META-004/005). Desktop only. */
export function MetadataPanel() {
  const t = useT()

  const panelOpen = useAppStore(s => s.ui.panelOpen)
  const togglePanel = useAppStore(s => s.ui.togglePanel)
  const activeImageId = useAppStore(s => s.catalog.activeImageId)
  const activeImage = useAppStore(s =>
    s.catalog.activeImageId ? s.catalog.images.find(img => img.id === s.catalog.activeImageId) : undefined
  )

  // Collapsed: a thin in-flow reopen rail on the right edge — no absolute button
  // floating over the grid/photo.
  if (!panelOpen) {
    return (
      <div className="hidden shrink-0 border-l border-panel-border bg-panel md:block">
        <IconTooltip label={t("metadata.metadata-panel.show-metadata-panel")} side="left">
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("metadata.metadata-panel.show-metadata-panel")}
            className="h-9 w-8 rounded-none"
            onClick={togglePanel}
          >
            <PanelRightOpen aria-hidden className="size-4!" />
          </Button>
        </IconTooltip>
      </div>
    )
  }

  return (
    <aside
      aria-label={t("metadata.metadata-panel.metadata-panel")}
      className="[view-transition-name:right-panel] hidden w-80 shrink-0 flex-col overflow-hidden border-l border-panel-border bg-panel md:flex"
    >
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-panel-border pl-3 pr-1">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {t("common.metadata")}
        </span>
        <IconTooltip label={t("metadata.metadata-panel.hide-metadata-panel")} side="left">
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("metadata.metadata-panel.hide-metadata-panel")}
            className="focus-inset h-7 w-7"
            onClick={togglePanel}
          >
            <PanelRightClose aria-hidden className="size-4!" />
          </Button>
        </IconTooltip>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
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

  return (
    <Accordion type="multiple" defaultValue={["info", "exif", "keywords", "file"]}>
      <AccordionItem value="info">
        <AccordionTrigger className="px-4 py-2 text-xs font-semibold uppercase tracking-wider">
          {t("common.info")}
        </AccordionTrigger>
        <AccordionContent className="px-4 pb-3">
          <InfoSection image={image} />
        </AccordionContent>
      </AccordionItem>

      <AccordionItem value="exif">
        <AccordionTrigger className="px-4 py-2 text-xs font-semibold uppercase tracking-wider">
          {t("metadata.metadata-panel.exif")}
        </AccordionTrigger>
        <AccordionContent className="px-4 pb-3">
          <ExifSection image={image} />
        </AccordionContent>
      </AccordionItem>

      <AccordionItem value="keywords">
        <AccordionTrigger className="px-4 py-2 text-xs font-semibold uppercase tracking-wider">
          {t("common.keywords")}
        </AccordionTrigger>
        <AccordionContent className="px-4 pb-3">
          <KeywordsSection image={image} />
        </AccordionContent>
      </AccordionItem>

      <AccordionItem value="file">
        <AccordionTrigger className="px-4 py-2 text-xs font-semibold uppercase tracking-wider">
          {t("common.file")}
        </AccordionTrigger>
        <AccordionContent className="px-4 pb-3">
          <FileSection image={image} />
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  )
}
