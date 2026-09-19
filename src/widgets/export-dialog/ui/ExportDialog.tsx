/**
 * Export dialog (UID §14.3, PRD FR-EXP): format/quality/resize/watermark
 * options, naming templates, export presets, and batch progress.
 */
import { useEffect, useMemo, useRef, useState } from "react"
import { FolderOpen, Image as ImageIcon, Save, Trash2, Type } from "lucide-react"
import { useAppStore } from "@shared/store"
import type {
  ExportColorSpace,
  ExportFormat,
  ExportSettings,
  MetadataMode,
  ResizeMode,
  SharpenTarget,
  WatermarkKind,
  WatermarkSettings
} from "@engine/domain/preset"
import type { ImageRecord } from "@engine/domain/image-record"
import {
  buildFileName,
  canPickExportFolder,
  exportImages,
  getLastExportFolder,
  getLastExportSettings,
  pickExportFolder,
  saveWatermarkImage,
  watermarkImageUrl,
  type ExportDestination,
  type ExportDestinationKind
} from "@features/export"
import { EXPORT_DEFAULTS } from "@shared/config/constants"
import { uuid } from "@shared/lib/uuid"
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Slider,
  Switch,
  ToggleGroup,
  ToggleGroupItem,
  toast
} from "@shared/ui"

const DEFAULT_WATERMARK: WatermarkSettings = {
  enabled: false,
  kind: "text",
  text: "",
  imageRef: null,
  position: "bottom-right",
  opacity: 50,
  scale: 3
}

const MAX_LOGO_BYTES = 5 * 1024 * 1024

function defaultSettings(): ExportSettings {
  return {
    ...EXPORT_DEFAULTS,
    // Settings ▸ Performance ▸ Default export quality (UID §14.4) seeds this;
    // a previously used quality is restored over it when the dialog opens.
    quality: useAppStore.getState().ui.defaultExportQuality,
    namingTemplate: "{OriginalName}",
    watermark: { ...DEFAULT_WATERMARK }
  }
}

const FORMAT_LABELS: Record<ExportFormat, string> = {
  jpeg: "JPEG",
  png: "PNG",
  tiff: "TIFF"
}

const COLOR_SPACE_LABELS: Record<ExportColorSpace, string> = {
  srgb: "sRGB",
  "adobe-rgb": "Adobe RGB",
  "display-p3": "Display P3"
}

const RESIZE_LABELS: Record<ResizeMode, string> = {
  original: "Original",
  "long-edge": "Long Edge",
  "short-edge": "Short Edge",
  width: "Width",
  height: "Height",
  megapixels: "Megapixels"
}

const SHARPEN_LABELS: Record<SharpenTarget, string> = {
  none: "None",
  screen: "Screen",
  matte: "Matte",
  glossy: "Glossy"
}

const METADATA_LABELS: Record<MetadataMode, string> = {
  all: "All",
  copyright: "Copyright Only",
  none: "None"
}

const WATERMARK_POSITIONS: Array<{ value: WatermarkSettings["position"]; label: string }> = [
  { value: "top-left", label: "Top Left" },
  { value: "top-right", label: "Top Right" },
  { value: "center", label: "Center" },
  { value: "bottom-left", label: "Bottom Left" },
  { value: "bottom-right", label: "Bottom Right" }
]

/**
 * Runs the batch export in the background (the dialog closes first). Progress
 * and a ✕ to cancel live in the status bar (registered inside `exportImages`).
 */
async function executeExport(
  records: ImageRecord[],
  settings: ExportSettings,
  destination: ExportDestination
): Promise<void> {
  try {
    const result = await exportImages(records, settings, destination)
    if (result.cancelled) {
      toast({
        type: "info",
        title: "Export cancelled",
        description: result.exported > 0 ? `${result.exported} exported before cancelling.` : undefined
      })
    } else if (result.failed.length > 0) {
      toast({
        type: "warning",
        title: `Exported ${result.exported}, ${result.failed.length} failed`,
        description: result.failed[0]?.reason
      })
    } else {
      toast({
        type: "success",
        title: `Exported ${result.exported} photo${result.exported === 1 ? "" : "s"}`
      })
    }
  } catch (err) {
    toast({ type: "error", title: "Export failed", description: (err as Error).message })
  }
}

export function ExportDialog() {
  const open = useAppStore(s => s.ui.exportDialogOpen)
  const setOpen = useAppStore(s => s.ui.setExportDialogOpen)
  const images = useAppStore(s => s.catalog.images)
  const selectedImageIds = useAppStore(s => s.catalog.selectedImageIds)
  const activeImageId = useAppStore(s => s.catalog.activeImageId)
  const exportPresets = useAppStore(s => s.catalog.exportPresets)

  const [settings, setSettings] = useState<ExportSettings>(defaultSettings)
  const [presetId, setPresetId] = useState<string>("")
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const logoInputRef = useRef<HTMLInputElement>(null)

  // Destination is chosen once per export (UID §14.3 "Location"), so a batch
  // never opens one save dialog per photo.
  const projectMode = useAppStore(s => s.catalog.projectMode)
  const canPickFolder = canPickExportFolder()
  const [destinationKind, setDestinationKind] = useState<ExportDestinationKind>(
    canPickFolder ? "folder" : "downloads"
  )
  const [exportFolder, setExportFolder] = useState<FileSystemDirectoryHandle | null>(null)

  // Older saved settings predate `kind` — they were text watermarks
  const watermarkKind: WatermarkKind = settings.watermark.kind ?? "text"

  const records = useMemo(() => {
    if (selectedImageIds.length > 0) {
      const set = new Set(selectedImageIds)
      return images.filter(i => set.has(i.id))
    }
    const active = images.find(i => i.id === activeImageId)
    return active ? [active] : []
  }, [images, selectedImageIds, activeImageId])

  // Restore the last used settings + destination folder when the dialog opens
  useEffect(() => {
    if (!open) return
    let cancelled = false
    getLastExportSettings().then(last => {
      if (cancelled || !last) return
      setSettings({
        ...defaultSettings(),
        ...last,
        watermark: { ...DEFAULT_WATERMARK, ...last.watermark }
      })
    })
    getLastExportFolder().then(handle => {
      if (!cancelled && handle) setExportFolder(handle)
    })
    return () => {
      cancelled = true
    }
  }, [open])

  const update = <K extends keyof ExportSettings>(key: K, value: ExportSettings[K]) => {
    setSettings(prev => ({ ...prev, [key]: value }))
    setPresetId("")
  }

  const updateWatermark = <K extends keyof WatermarkSettings>(key: K, value: WatermarkSettings[K]) => {
    setSettings(prev => ({ ...prev, watermark: { ...prev.watermark, [key]: value } }))
    setPresetId("")
  }

  /** Stores the picked logo in project storage and keeps its ref (FR-EXP-002). */
  const handleLogoUpload = async (file: File) => {
    if (file.size > MAX_LOGO_BYTES) {
      toast({
        type: "error",
        title: "Logo too large",
        description: "Choose an image under 5MB."
      })
      return
    }
    try {
      const ref = await saveWatermarkImage(file)
      updateWatermark("imageRef", ref)
    } catch (err) {
      toast({ type: "error", title: "Could not load logo", description: (err as Error).message })
    }
  }

  // Preview thumbnail for the chosen logo; revoked when it changes
  useEffect(() => {
    const ref = settings.watermark.imageRef
    if (!ref || watermarkKind !== "image") {
      setLogoUrl(null)
      return
    }
    let url: string | null = null
    let cancelled = false
    watermarkImageUrl(ref).then(resolved => {
      if (cancelled) {
        if (resolved) URL.revokeObjectURL(resolved)
        return
      }
      url = resolved
      setLogoUrl(resolved)
    })
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [settings.watermark.imageRef, watermarkKind])

  const applyPreset = (id: string) => {
    const preset = exportPresets.find(p => p.id === id)
    if (!preset) return
    setSettings({
      ...defaultSettings(),
      ...preset.settings,
      watermark: { ...DEFAULT_WATERMARK, ...preset.settings.watermark }
    })
    setPresetId(id)
  }

  const handleSavePreset = () => {
    const name = window.prompt("Export preset name")
    if (!name || !name.trim()) return
    const preset = { id: uuid(), name: name.trim(), settings }
    useAppStore.getState().catalog.addExportPreset(preset)
    setPresetId(preset.id)
    toast({ type: "success", title: `Preset "${preset.name}" saved` })
  }

  const handleDeletePreset = () => {
    if (!presetId) return
    useAppStore.getState().catalog.deleteExportPreset(presetId)
    setPresetId("")
  }

  const chooseFolder = async () => {
    const handle = await pickExportFolder()
    if (handle) {
      setExportFolder(handle)
      setDestinationKind("folder")
    }
  }

  const handleExport = async () => {
    if (records.length === 0) return

    // Folder mode with nothing picked yet: open the picker from this click
    // (a user gesture) instead of failing — one dialog for the whole batch.
    let folder = exportFolder
    if (destinationKind === "folder" && !folder) {
      folder = await pickExportFolder()
      if (!folder) return // user cancelled
      setExportFolder(folder)
    }

    // Close immediately and run in the background — progress + a ✕ to cancel
    // live in the status bar, so the user can keep editing while it renders.
    const recs = records
    const opts = settings
    const destination = { kind: destinationKind, directory: folder }
    setOpen(false)
    void executeExport(recs, opts, destination)
  }

  const namePreview =
    records.length > 0 ? buildFileName(settings.namingTemplate, records[0], 1, settings.format) : null

  const resizeIsMp = settings.resizeMode === "megapixels"
  const resizeDisplayValue = resizeIsMp ? settings.resizeValue / 100 : settings.resizeValue

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="text-sm">Export</DialogTitle>
          <DialogDescription className="text-xs">
            Render and save {records.length} photo{records.length === 1 ? "" : "s"} with the settings below.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-6 md:grid-cols-2">
          {/* LEFT column — image settings */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="export-format" className="text-xs">
                Format
              </Label>
              <Select value={settings.format} onValueChange={v => update("format", v as ExportFormat)}>
                <SelectTrigger id="export-format" className="h-8 w-40 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(FORMAT_LABELS) as ExportFormat[]).map(f => (
                    <SelectItem key={f} value={f} className="text-xs">
                      {FORMAT_LABELS[f]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {settings.format === "jpeg" && (
              <div className="flex items-center gap-3">
                <Label htmlFor="export-quality" className="w-20 shrink-0 text-xs">
                  Quality
                </Label>
                <Slider
                  id="export-quality"
                  aria-label="JPEG quality"
                  min={1}
                  max={100}
                  step={1}
                  value={[settings.quality]}
                  onValueChange={([v]) => update("quality", v)}
                />
                <span className="w-8 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                  {settings.quality}
                </span>
              </div>
            )}

            {settings.format !== "jpeg" && (
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="export-bitdepth" className="text-xs">
                  Bit Depth
                </Label>
                <Select
                  value={String(settings.bitDepth ?? 8)}
                  onValueChange={v => update("bitDepth", Number(v) as 8 | 16)}
                >
                  <SelectTrigger id="export-bitdepth" className="h-8 w-40 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="8">8-bit</SelectItem>
                    <SelectItem value="16">16-bit</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
            {settings.format !== "jpeg" && (settings.bitDepth ?? 8) === 16 && (
              <p className="text-xs text-muted-foreground">
                Full 16-bit from the render pipeline; falls back to 8-bit if the browser can&rsquo;t read it back.
              </p>
            )}

            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="export-colorspace" className="text-xs">
                Color Space
              </Label>
              <Select value={settings.colorSpace} onValueChange={v => update("colorSpace", v as ExportColorSpace)}>
                <SelectTrigger id="export-colorspace" className="h-8 w-40 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(COLOR_SPACE_LABELS) as ExportColorSpace[]).map(cs => (
                    <SelectItem key={cs} value={cs} className="text-xs">
                      {COLOR_SPACE_LABELS[cs]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {settings.colorSpace !== "srgb" && settings.format === "tiff" && (
              <p className="text-right text-xs text-muted-foreground">
                TIFF exports stay sRGB — choose JPEG or PNG for {COLOR_SPACE_LABELS[settings.colorSpace]}
              </p>
            )}

            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="export-resize" className="text-xs">
                Resize
              </Label>
              <div className="flex items-center gap-2">
                <Select value={settings.resizeMode} onValueChange={v => update("resizeMode", v as ResizeMode)}>
                  <SelectTrigger id="export-resize" className="h-8 w-32 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(RESIZE_LABELS) as ResizeMode[]).map(m => (
                      <SelectItem key={m} value={m} className="text-xs">
                        {RESIZE_LABELS[m]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {settings.resizeMode !== "original" && (
                  <div className="flex items-center gap-1">
                    <Input
                      id="export-resize-value"
                      name="export-resize-value"
                      type="number"
                      aria-label={resizeIsMp ? "Target megapixels" : "Target size in pixels"}
                      min={resizeIsMp ? 0.1 : 16}
                      step={resizeIsMp ? 0.1 : 1}
                      value={resizeDisplayValue}
                      onChange={e => {
                        const n = Number(e.target.value)
                        if (!Number.isFinite(n)) return
                        update("resizeValue", resizeIsMp ? Math.round(n * 100) : Math.round(n))
                      }}
                      className="h-8 w-20 text-xs"
                    />
                    <span className="text-xs text-muted-foreground">{resizeIsMp ? "MP" : "px"}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="export-ppi" className="text-xs">
                Resolution
              </Label>
              <div className="flex items-center gap-1">
                <Input
                  id="export-ppi"
                  type="number"
                  min={72}
                  max={600}
                  value={settings.ppi}
                  onChange={e => {
                    const n = Number(e.target.value)
                    if (!Number.isFinite(n)) return
                    update("ppi", Math.min(600, Math.max(72, Math.round(n))))
                  }}
                  className="h-8 w-20 text-xs"
                />
                <span className="text-xs text-muted-foreground">PPI</span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="export-sharpen" className="text-xs">
                Sharpen For
              </Label>
              <Select value={settings.sharpenFor} onValueChange={v => update("sharpenFor", v as SharpenTarget)}>
                <SelectTrigger id="export-sharpen" className="h-8 w-40 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(SHARPEN_LABELS) as SharpenTarget[]).map(s => (
                    <SelectItem key={s} value={s} className="text-xs">
                      {SHARPEN_LABELS[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="export-metadata" className="text-xs">
                Metadata
              </Label>
              <Select value={settings.metadata} onValueChange={v => update("metadata", v as MetadataMode)}>
                <SelectTrigger id="export-metadata" className="h-8 w-40 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(METADATA_LABELS) as MetadataMode[]).map(m => (
                    <SelectItem key={m} value={m} className="text-xs">
                      {METADATA_LABELS[m]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <p className="text-right text-xs text-muted-foreground">
              &ldquo;All&rdquo; keeps EXIF for JPEG originals; RAW/PNG exports carry none
            </p>

            <Separator />

            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="export-watermark" className="text-xs">
                Watermark
              </Label>
              <Switch
                id="export-watermark"
                checked={settings.watermark.enabled}
                onCheckedChange={v => updateWatermark("enabled", v === true)}
              />
            </div>

            {settings.watermark.enabled && (
              <div className="flex flex-col gap-3 rounded-md border border-panel-border bg-panel p-3">
                <ToggleGroup
                  type="single"
                  value={watermarkKind}
                  onValueChange={v => v && updateWatermark("kind", v as WatermarkKind)}
                  className="self-start"
                  aria-label="Watermark type"
                >
                  <ToggleGroupItem value="text" className="h-7 px-3 text-xs">
                    <Type aria-hidden className="mr-1.5 h-3 w-3" />
                    Text
                  </ToggleGroupItem>
                  <ToggleGroupItem value="image" className="h-7 px-3 text-xs">
                    <ImageIcon aria-hidden className="mr-1.5 h-3 w-3" />
                    Graphic
                  </ToggleGroupItem>
                </ToggleGroup>

                {watermarkKind === "text" ? (
                  <Input
                    id="export-wm-text"
                    name="export-wm-text"
                    aria-label="Watermark text"
                    placeholder="© Your Name"
                    value={settings.watermark.text}
                    onChange={e => updateWatermark("text", e.target.value)}
                    className="h-8 text-xs"
                  />
                ) : (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                      {logoUrl ? (
                        <img
                          src={logoUrl}
                          alt="Watermark preview"
                          className="h-10 w-10 shrink-0 rounded border border-panel-border bg-checkerboard object-contain"
                        />
                      ) : (
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded border border-dashed border-panel-border text-muted-foreground">
                          <ImageIcon aria-hidden className="h-4 w-4" />
                        </div>
                      )}
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        className="hidden"
                        onChange={e => {
                          const file = e.target.files?.[0]
                          e.target.value = ""
                          if (file) void handleLogoUpload(file)
                        }}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() => logoInputRef.current?.click()}
                      >
                        {settings.watermark.imageRef ? "Replace…" : "Choose Logo…"}
                      </Button>
                      {settings.watermark.imageRef && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-8 text-xs"
                          onClick={() => updateWatermark("imageRef", null)}
                        >
                          Remove
                        </Button>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground">PNG with transparency works best · max 5MB</p>
                  </div>
                )}
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="export-wm-position" className="text-xs">
                    Position
                  </Label>
                  <Select
                    value={settings.watermark.position}
                    onValueChange={v => updateWatermark("position", v as WatermarkSettings["position"])}
                  >
                    <SelectTrigger id="export-wm-position" className="h-8 w-36 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {WATERMARK_POSITIONS.map(p => (
                        <SelectItem key={p.value} value={p.value} className="text-xs">
                          {p.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-3">
                  <Label className="w-16 shrink-0 text-xs" htmlFor="export-wm-opacity">
                    Opacity
                  </Label>
                  <Slider
                    id="export-wm-opacity"
                    aria-label="Watermark opacity"
                    min={0}
                    max={100}
                    step={1}
                    value={[settings.watermark.opacity]}
                    onValueChange={([v]) => updateWatermark("opacity", v)}
                  />
                  <span className="w-8 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                    {settings.watermark.opacity}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <Label className="w-16 shrink-0 text-xs" htmlFor="export-wm-scale">
                    {watermarkKind === "image" ? "Size" : "Scale"}
                  </Label>
                  <Slider
                    id="export-wm-scale"
                    aria-label={watermarkKind === "image" ? "Watermark size" : "Watermark scale"}
                    min={1}
                    max={watermarkKind === "image" ? 50 : 20}
                    step={1}
                    value={[settings.watermark.scale]}
                    onValueChange={([v]) => updateWatermark("scale", v)}
                  />
                  <span className="w-8 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                    {settings.watermark.scale}%
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT column — destination, naming, presets, summary */}
          <div className="flex flex-col gap-3">
            {/* Location (UID §14.3): one destination for the whole batch */}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="export-destination" className="text-xs">
                Destination
              </Label>
              <Select value={destinationKind} onValueChange={v => setDestinationKind(v as ExportDestinationKind)}>
                <SelectTrigger id="export-destination" className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {canPickFolder && (
                    <SelectItem value="folder" className="text-xs">
                      Choose folder…
                    </SelectItem>
                  )}
                  {projectMode === "directory" && (
                    <SelectItem value="source" className="text-xs">
                      Same as source
                    </SelectItem>
                  )}
                  <SelectItem value="downloads" className="text-xs">
                    Downloads
                  </SelectItem>
                </SelectContent>
              </Select>

              {destinationKind === "folder" && (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 shrink-0 gap-1.5 text-xs"
                    onClick={() => void chooseFolder()}
                  >
                    <FolderOpen aria-hidden className="h-3.5 w-3.5" />
                    {exportFolder ? "Change…" : "Choose…"}
                  </Button>
                  <span
                    className="min-w-0 flex-1 truncate text-xs text-muted-foreground"
                    title={exportFolder?.name}
                  >
                    {exportFolder ? exportFolder.name : "No folder chosen yet"}
                  </span>
                </div>
              )}
              <p className="text-[11px] text-muted-foreground">
                {destinationKind === "folder"
                  ? "All photos are written here — you are asked once, not per photo."
                  : destinationKind === "source"
                    ? "Each photo is written next to its original file."
                    : "Files go to your browser's download folder."}
              </p>
            </div>

            <Separator />

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="export-naming" className="text-xs">
                File Naming
              </Label>
              <Input
                id="export-naming"
                value={settings.namingTemplate}
                onChange={e => update("namingTemplate", e.target.value)}
                className="h-8 font-mono text-xs"
              />
              <p className="text-xs text-muted-foreground">
                Tokens: <code className="rounded bg-muted px-1">{"{OriginalName}"}</code>{" "}
                <code className="rounded bg-muted px-1">{"{Sequence}"}</code>{" "}
                <code className="rounded bg-muted px-1">{"{Date}"}</code>
              </p>
              {namePreview && (
                <p className="truncate text-xs text-muted-foreground">
                  Preview: <span className="font-mono text-foreground">{namePreview}</span>
                </p>
              )}
            </div>

            <Separator />

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="export-preset" className="text-xs">
                Export Preset
              </Label>
              <div className="flex items-center gap-2">
                <Select value={presetId || undefined} onValueChange={applyPreset}>
                  <SelectTrigger id="export-preset" className="h-8 flex-1 text-xs">
                    <SelectValue
                      placeholder={exportPresets.length === 0 ? "No presets saved" : "Choose preset…"}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {exportPresets.map(p => (
                      <SelectItem key={p.id} value={p.id} className="text-xs">
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Save current settings as preset"
                  onClick={handleSavePreset}
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Delete selected preset"
                  onClick={handleDeletePreset}
                  disabled={!presetId}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            </div>

            <Separator />

            <p className="text-xs text-muted-foreground">
              Exporting {records.length} photo{records.length === 1 ? "" : "s"} — progress and cancel appear in the
              status bar so you can keep working.
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button size="sm" onClick={handleExport} disabled={records.length === 0}>
            Export
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
