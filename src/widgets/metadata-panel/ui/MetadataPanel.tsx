import { useMemo, useState } from "react"
import { AlertTriangle, PanelRightClose, PanelRightOpen, Plus, Trash2, X } from "lucide-react"
import { useAppStore } from "@shared/store"
import type { EditableMetadata, ImageRecord } from "@engine/domain/image-record"
import { collectKeywordSuggestions, splitKeywordPath } from "@features/catalog"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Badge,
  Button,
  IconTooltip,
  Input,
  Label
} from "@shared/ui"
import {
  formatAperture,
  formatBytes,
  formatCoordinates,
  formatDate,
  formatFocalLength,
  formatMegapixels,
  formatShutter,
  parseCoordinates
} from "@shared/lib/format"
import { cn } from "@shared/lib/cn"

/** Right metadata panel for Library view (PRD FR-META-004/005). Desktop only. */
export function MetadataPanel() {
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
        <IconTooltip label="Show metadata panel" side="left">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Show metadata panel"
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
      aria-label="Metadata panel"
      className="hidden w-80 shrink-0 flex-col overflow-hidden border-l border-panel-border bg-panel md:flex"
    >
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-panel-border pl-3 pr-1">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Metadata</span>
        <IconTooltip label="Hide metadata panel" side="left">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Hide metadata panel"
            className="h-7 w-7"
            onClick={togglePanel}
          >
            <PanelRightClose aria-hidden className="size-4!" />
          </Button>
        </IconTooltip>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {!activeImage || !activeImageId ? (
          <p className="p-4 text-xs text-muted-foreground">No image selected</p>
        ) : (
          <PanelBody key={activeImage.id} image={activeImage} />
        )}
      </div>
    </aside>
  )
}

function PanelBody({ image }: { image: ImageRecord }) {
  return (
    <Accordion type="multiple" defaultValue={["info", "exif", "keywords", "file"]}>
      <AccordionItem value="info">
        <AccordionTrigger className="px-4 py-2 text-xs font-semibold uppercase tracking-wider">
          Info
        </AccordionTrigger>
        <AccordionContent className="px-4 pb-3">
          <InfoSection image={image} />
        </AccordionContent>
      </AccordionItem>

      <AccordionItem value="exif">
        <AccordionTrigger className="px-4 py-2 text-xs font-semibold uppercase tracking-wider">
          EXIF
        </AccordionTrigger>
        <AccordionContent className="px-4 pb-3">
          <ExifSection image={image} />
        </AccordionContent>
      </AccordionItem>

      <AccordionItem value="keywords">
        <AccordionTrigger className="px-4 py-2 text-xs font-semibold uppercase tracking-wider">
          Keywords
        </AccordionTrigger>
        <AccordionContent className="px-4 pb-3">
          <KeywordsSection image={image} />
        </AccordionContent>
      </AccordionItem>

      <AccordionItem value="file">
        <AccordionTrigger className="px-4 py-2 text-xs font-semibold uppercase tracking-wider">
          File
        </AccordionTrigger>
        <AccordionContent className="px-4 pb-3">
          <FileSection image={image} />
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  )
}

type TextMetadataField = "title" | "caption" | "copyright"

/** The location actually in force: a manual override, else the camera's own. */
export function effectiveLocation(image: ImageRecord): { lat: number; lng: number } | undefined {
  return image.metadata.location ?? image.exif.gps
}

function InfoSection({ image }: { image: ImageRecord }) {
  const [locationError, setLocationError] = useState(false)

  const patch = (updates: Partial<EditableMetadata>) => {
    const catalog = useAppStore.getState().catalog
    const current = catalog.images.find(img => img.id === image.id)
    if (!current) return
    catalog.updateImage(image.id, { metadata: { ...current.metadata, ...updates } })
  }

  const commitText = (field: TextMetadataField, value: string) => {
    const current = useAppStore.getState().catalog.images.find(img => img.id === image.id)
    if (!current || (current.metadata[field] ?? "") === value) return
    patch({ [field]: value })
  }

  const commitLocation = (value: string) => {
    if (value.trim() === "") {
      setLocationError(false)
      // Clearing drops the override so the camera's EXIF reading resurfaces.
      if (image.metadata.location) patch({ location: undefined })
      return
    }
    const parsed = parseCoordinates(value)
    if (!parsed) {
      setLocationError(true)
      return
    }
    setLocationError(false)
    patch({ location: parsed })
  }

  const fields: { field: TextMetadataField; label: string }[] = [
    { field: "title", label: "Title" },
    { field: "caption", label: "Caption" },
    { field: "copyright", label: "Copyright" }
  ]

  const location = effectiveLocation(image)
  const fromCamera = !image.metadata.location && image.exif.gps !== undefined

  return (
    <div className="flex flex-col gap-2">
      {fields.map(({ field, label }) => (
        <div key={field} className="flex flex-col gap-1">
          <Label htmlFor={`meta-${field}`} className="text-xs text-muted-foreground">
            {label}
          </Label>
          <Input
            id={`meta-${field}`}
            className="h-7 text-xs"
            defaultValue={image.metadata[field] ?? ""}
            onBlur={e => commitText(field, e.target.value)}
            onKeyDown={e => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur()
            }}
          />
        </div>
      ))}

      <div className="flex flex-col gap-1">
        <Label htmlFor="meta-location" className="text-xs text-muted-foreground">
          Location
        </Label>
        <Input
          id="meta-location"
          className="h-7 font-mono text-xs"
          placeholder="-8.409518, 115.188919"
          aria-invalid={locationError}
          aria-describedby="meta-location-hint"
          defaultValue={location ? `${location.lat.toFixed(6)}, ${location.lng.toFixed(6)}` : ""}
          onBlur={e => commitLocation(e.target.value)}
          onKeyDown={e => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur()
          }}
        />
        <p
          id="meta-location-hint"
          className={cn("text-xs", locationError ? "text-status-error" : "text-muted-foreground")}
        >
          {locationError
            ? "Enter latitude and longitude, e.g. -8.409518, 115.188919"
            : fromCamera
              ? "From the camera. Editing overrides it; clearing restores it."
              : image.metadata.location
                ? "Manually set. Clear the field to restore the camera reading."
                : "Latitude, longitude in decimal degrees."}
        </p>
      </div>
    </div>
  )
}

function ExifRow({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="truncate text-right text-foreground" title={value}>
        {value}
      </dd>
    </>
  )
}

function ExifSection({ image }: { image: ImageRecord }) {
  const { exif, dimensions } = image
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 font-mono text-xs">
      <ExifRow label="Camera" value={exif.camera ?? "—"} />
      <ExifRow label="Lens" value={exif.lens ?? "—"} />
      <ExifRow label="Focal" value={formatFocalLength(exif.focalLength)} />
      <ExifRow label="Aperture" value={formatAperture(exif.aperture)} />
      <ExifRow label="Shutter" value={formatShutter(exif.shutter)} />
      <ExifRow label="ISO" value={exif.iso != null ? String(exif.iso) : "—"} />
      <ExifRow label="Dimensions" value={`${dimensions.width} × ${dimensions.height}`} />
      <ExifRow label="Megapixels" value={formatMegapixels(dimensions.width, dimensions.height)} />
      <ExifRow label="Size" value={formatBytes(image.fileSize)} />
      <ExifRow label="Captured" value={formatDate(image.captureDate)} />
      <ExifRow label="Color Space" value={exif.colorSpace ?? "—"} />
      <ExifRow label="GPS" value={formatCoordinates(effectiveLocation(image))} />
    </dl>
  )
}

function KeywordsSection({ image }: { image: ImageRecord }) {
  const [draft, setDraft] = useState("")
  const images = useAppStore(s => s.catalog.images)

  /** Existing catalog keywords matching the draft, minus ones already assigned. */
  const suggestions = useMemo(() => {
    const assigned = new Set(image.keywords.map(k => k.toLowerCase()))
    return collectKeywordSuggestions(images, draft, 6 + assigned.size)
      .filter(k => !assigned.has(k.toLowerCase()))
      .slice(0, 6)
  }, [images, draft, image.keywords])

  const targetIds = () => {
    const catalog = useAppStore.getState().catalog
    return catalog.selectedImageIds.length > 0 ? catalog.selectedImageIds : [image.id]
  }

  const addDraft = () => {
    const keywords = draft
      .split(",")
      .map(k => splitKeywordPath(k).join("/"))
      .filter(Boolean)
    if (keywords.length === 0) return
    useAppStore.getState().catalog.addKeywords(targetIds(), keywords)
    setDraft("")
  }

  const addSuggestion = (keyword: string) => {
    useAppStore.getState().catalog.addKeywords(targetIds(), [keyword])
    setDraft("")
  }

  return (
    <div className="flex flex-col gap-2">
      {image.keywords.length > 0 && (
        <ul className="flex flex-wrap gap-1" aria-label="Keywords">
          {image.keywords.map(kw => (
            <li
              key={kw}
              title={kw}
              className="flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs text-foreground"
            >
              {splitKeywordPath(kw).pop() ?? kw}
              <button
                type="button"
                aria-label={`Remove keyword ${kw}`}
                className="rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                onClick={() => useAppStore.getState().catalog.removeKeyword([image.id], kw)}
              >
                <X aria-hidden className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Input
        id="meta-keywords"
        name="meta-keywords"
        aria-label="Add keywords"
        placeholder="Add keywords (a/b/c for hierarchy)…"
        className="h-7 text-xs"
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onKeyDown={e => {
          if (e.key === "Enter") addDraft()
        }}
      />
      {suggestions.length > 0 && (
        <ul className="flex flex-wrap gap-1" aria-label="Keyword suggestions">
          {suggestions.map(kw => (
            <li key={kw}>
              <button
                type="button"
                title={kw}
                className="rounded-full border border-panel-border px-2 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                onClick={() => addSuggestion(kw)}
              >
                {kw}
              </button>
            </li>
          ))}
        </ul>
      )}
      <KeywordSetsBlock image={image} targetIds={targetIds} />
    </div>
  )
}

/** Reusable keyword sets (FR-META-005): one-click tagging of the selection. */
function KeywordSetsBlock({ image, targetIds }: { image: ImageRecord; targetIds: () => string[] }) {
  const keywordSets = useAppStore(s => s.catalog.keywordSets)
  const [activeSetId, setActiveSetId] = useState<string | null>(null)
  const activeSet = keywordSets.find(s => s.id === activeSetId) ?? keywordSets[0] ?? null

  const apply = (keywords: string[]) => useAppStore.getState().catalog.addKeywords(targetIds(), keywords)

  const saveCurrent = () => {
    if (image.keywords.length === 0) return
    const name = window.prompt("Name this keyword set:", `Set ${keywordSets.length + 1}`)
    if (name && name.trim()) {
      setActiveSetId(useAppStore.getState().catalog.createKeywordSet(name.trim(), image.keywords))
    }
  }

  return (
    <div className="mt-1 border-t border-panel-border pt-2">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Keyword Sets
        </span>
        <IconTooltip label="Save current keywords as a set" side="left">
          <Button
            variant="ghost"
            size="icon"
            className="h-5 w-5"
            aria-label="Save current keywords as a set"
            disabled={image.keywords.length === 0}
            onClick={saveCurrent}
          >
            <Plus aria-hidden className="size-3.5!" />
          </Button>
        </IconTooltip>
      </div>
      {keywordSets.length === 0 ? (
        <p className="text-[11px] text-muted-foreground/70">
          Add keywords, then save them as a reusable set for one-click tagging.
        </p>
      ) : (
        <>
          <div className="mb-1.5 flex flex-wrap items-center gap-1">
            {keywordSets.map(set => (
              <button
                key={set.id}
                type="button"
                onClick={() => setActiveSetId(set.id)}
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                  activeSet?.id === set.id
                    ? "bg-selection text-primary-foreground"
                    : "bg-muted text-foreground hover:bg-accent"
                )}
              >
                {set.name}
              </button>
            ))}
          </div>
          {activeSet && (
            <div className="space-y-1.5">
              <div className="flex flex-wrap gap-1" aria-label={`Keywords in ${activeSet.name}`}>
                {activeSet.keywords.map(kw => (
                  <button
                    key={kw}
                    type="button"
                    title={`Apply ${kw}`}
                    className="rounded-full border border-panel-border px-2 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    onClick={() => apply([kw])}
                  >
                    {splitKeywordPath(kw).pop() ?? kw}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-6 text-xs"
                  onClick={() => apply(activeSet.keywords)}
                >
                  Apply all
                </Button>
                <IconTooltip label="Delete set" side="right">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 text-status-error"
                    aria-label={`Delete keyword set ${activeSet.name}`}
                    onClick={() => {
                      if (window.confirm(`Delete keyword set “${activeSet.name}”?`)) {
                        useAppStore.getState().catalog.deleteKeywordSet(activeSet.id)
                      }
                    }}
                  >
                    <Trash2 aria-hidden className="size-3.5!" />
                  </Button>
                </IconTooltip>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function FileSection({ image }: { image: ImageRecord }) {
  const format = image.isRaw ? "RAW" : (image.mimeType.split("/")[1] ?? "image").toUpperCase()
  return (
    <div className="flex flex-col gap-1.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-foreground" title={image.fileName}>
          {image.fileName}
        </span>
        <Badge variant={image.isRaw ? "secondary" : "default"}>{format}</Badge>
      </div>
      <p className="truncate text-muted-foreground" title={image.relativePath}>
        {image.relativePath}
      </p>
      {image.missing && (
        <p className="flex items-center gap-1.5 text-status-warning">
          <AlertTriangle aria-hidden className="h-3.5 w-3.5 shrink-0" />
          Source file is missing
        </p>
      )}
      {image.unsupported && (
        <p className="flex items-start gap-1.5 text-status-warning">
          <AlertTriangle aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 wrap-break-word">
            {image.decodeError ?? "Format not supported by this browser"}
          </span>
        </p>
      )}
    </div>
  )
}
