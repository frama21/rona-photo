/** Presets panel: built-in + user presets with save / import / export (PRD FR-PRE-001/002). */
import * as React from "react"
import { Download, Plus, Trash2, Upload } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { applyPartialSettings, extractPanels, PANEL_LABELS, type PanelKey } from "@/shared/entities/edit-settings"
import { renderSignature } from "@/shared/entities/image-record"
import { BUILT_IN_PRESETS, type Preset } from "@/shared/entities/preset"
import { renderSettingsPreview } from "@/shared/services/catalog"
import { saveBlob } from "@/core/storage/helpers/filesystem-api.helper"
import { cn } from "@/shared/helpers/cn.helper"
import { uuid } from "@/shared/helpers/uuid.helper"
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  toast
} from "@/shared/components/ui"
import { parsePresetImport, serializePresets } from "../services/preset-io.service"
import { groupByFolder, PresetGallery } from "./PresetGallery"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../stores/editor.store"

const DEFAULT_SAVE_PANELS: PanelKey[] = ["light", "color", "colorGrading", "hsl", "effects", "detail"]

/** Lets a hovered/focused PresetRow ask the panel to render its live preview. */
const PreviewHoverContext = React.createContext<(preset: Preset | null) => void>(() => {})

interface PresetRowProps {
  preset: Preset
  deletable: boolean
}

function PresetRow({ preset, deletable }: PresetRowProps): React.JSX.Element {
  const t = useT()

  const applyPreset = useEditorStore(s => s.applyPresetToCurrent)
  const deletePreset = useAppStore(s => s.catalog.deletePreset)
  const onHover = React.useContext(PreviewHoverContext)

  return (
    <div className="group flex min-h-11 items-center gap-1 md:min-h-7">
      <button
        type="button"
        onClick={() => applyPreset(preset.id)}
        onMouseEnter={() => onHover(preset)}
        onMouseLeave={() => onHover(null)}
        onFocus={() => onHover(preset)}
        onBlur={() => onHover(null)}
        className="min-w-0 flex-1 truncate rounded px-2 py-1 text-left text-xs text-foreground hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        title={preset.name}
      >
        {preset.name}
      </button>
      {deletable && (
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6 shrink-0 opacity-0 focus-visible:opacity-100 group-hover:opacity-100 [&_svg]:size-3.5"
          aria-label={t("presets.presets-panel.delete-preset", { name: preset.name })}
          onClick={() => {
            if (window.confirm(t("presets.presets-panel.confirm-delete", { name: preset.name }))) {
              deletePreset(preset.id)
              toast({ type: "info", title: t("presets.presets-panel.preset-deleted", { name: preset.name }) })
            }
          }}
        >
          <Trash2 aria-hidden="true" />
        </Button>
      )}
    </div>
  )
}

function FolderGroup({
  folder,
  presets,
  deletable
}: {
  folder: string
  presets: Preset[]
  deletable: boolean
}): React.JSX.Element {
  return (
    <div>
      <p className="px-2 pb-0.5 pt-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {folder}
      </p>
      {presets.map(preset => (
        <PresetRow key={preset.id} preset={preset} deletable={deletable} />
      ))}
    </div>
  )
}

function SavePresetDialog({
  open,
  onOpenChange
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const t = useT()

  const addPreset = useAppStore(s => s.catalog.addPreset)
  const [name, setName] = React.useState("")
  const [folder, setFolder] = React.useState("My Presets")
  const [panels, setPanels] = React.useState<PanelKey[]>(DEFAULT_SAVE_PANELS)

  React.useEffect(() => {
    if (open) {
      setName("")
      setFolder("My Presets")
      setPanels(DEFAULT_SAVE_PANELS)
    }
  }, [open])

  /**
   * Ticks or unticks a panel for the new preset.
   * @param panel - The panel.
   * @param checked - Whether it is ticked.
   */
  const togglePanel = (panel: PanelKey, checked: boolean): void => {
    setPanels(prev => (checked ? [...prev, panel] : prev.filter(p => p !== panel)))
  }

  /** Saves the ticked panels of the current settings as a user preset. */
  const save = (): void => {
    const trimmed = name.trim()
    if (!trimmed || panels.length === 0) return
    const settings = extractPanels(useEditorStore.getState().editSettings, panels)
    addPreset({
      id: uuid(),
      name: trimmed,
      folder: folder.trim() || "My Presets",
      category: "user",
      createdAt: new Date().toISOString(),
      panels,
      settings
    })
    toast({ type: "success", title: t("common.preset-name-saved", { name: trimmed }) })
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{t("presets.presets-panel.save-preset")}</DialogTitle>
          <DialogDescription>{t("presets.presets-panel.capture-the-current-develop")}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="preset-name" className="text-xs">
              {t("common.name")}
            </Label>
            <Input
              id="preset-name"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder={t("presets.presets-panel.e-g-moody-portrait")}
              className="h-8 text-sm"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="preset-folder" className="text-xs">
              {t("presets.presets-panel.folder")}
            </Label>
            <Input
              id="preset-folder"
              value={folder}
              onChange={e => setFolder(e.target.value)}
              className="h-8 text-sm"
            />
          </div>
          <fieldset>
            <legend className="pb-1.5 text-xs font-medium text-foreground">
              {t("presets.presets-panel.included-panels")}
            </legend>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
              {(Object.keys(PANEL_LABELS) as PanelKey[]).map(panel => (
                <label key={panel} className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
                  <Checkbox
                    checked={panels.includes(panel)}
                    onCheckedChange={checked => togglePanel(panel, checked === true)}
                    aria-label={PANEL_LABELS[panel]}
                  />
                  {PANEL_LABELS[panel]}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button size="sm" onClick={save} disabled={!name.trim() || panels.length === 0}>
            {t("presets.presets-panel.save-preset")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Embeddable presets panel; `compact` (mobile) swaps the list for the preview gallery. */
export function PresetsPanel({ compact = false }: { compact?: boolean }): React.JSX.Element {
  const t = useT()

  const userPresets = useAppStore(s => s.catalog.presets)
  const addPreset = useAppStore(s => s.catalog.addPreset)
  const [saveOpen, setSaveOpen] = React.useState(false)
  const fileInputRef = React.useRef<HTMLInputElement>(null)

  // Live-preview of a preset applied to the image currently open in Develop.
  const id = useEditorStore(s => s.editingImageId)
  const editingImage = useAppStore(s => {
    return id ? s.catalog.images.find(i => i.id === id) : undefined
  })
  const [hovered, setHovered] = React.useState<Preset | null>(null)
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null)
  const previewCache = React.useRef(new Map<string, string>())

  React.useEffect(() => {
    if (!hovered || !editingImage) {
      setPreviewUrl(null)
      return
    }
    const key = `${editingImage.id}:${hovered.id}:${renderSignature(editingImage)}`
    const cached = previewCache.current.get(key)
    if (cached) {
      setPreviewUrl(cached)
      return
    }
    let cancelled = false
    setPreviewUrl(null)
    const merged = applyPartialSettings(editingImage.editSettings, hovered.settings)
    void renderSettingsPreview(editingImage, merged, editingImage.masks).then(url => {
      if (cancelled || !url) return
      previewCache.current.set(key, url)
      setPreviewUrl(url)
    })
    return () => {
      cancelled = true
    }
  }, [hovered, editingImage])

  const builtInGroups = React.useMemo(() => groupByFolder(BUILT_IN_PRESETS), [])
  const userGroups = React.useMemo(() => groupByFolder(userPresets), [userPresets])

  /**
   * Imports presets from a LUMEN JSON, .xmp or .lrtemplate file.
   * @param file - The picked file.
   */
  const handleImportFile = async (file: File): Promise<void> => {
    try {
      const presets = parsePresetImport(file.name, await file.text())
      for (const preset of presets) addPreset(preset)
      const format = file.name.toLowerCase().endsWith(".xmp")
        ? "XMP"
        : file.name.toLowerCase().endsWith(".lrtemplate")
          ? "Lightroom template"
          : "JSON"
      toast({
        type: "success",
        title: t("presets.presets-panel.presets-imported", { count: presets.length, format })
      })
    } catch (err) {
      toast({
        type: "error",
        title: t("presets.presets-panel.preset-import-failed"),
        description: err instanceof Error ? err.message : "Unknown error"
      })
    }
  }

  /** Saves the user presets as a JSON file. */
  const handleExport = async (): Promise<void> => {
    const json = serializePresets(userPresets)
    const result = await saveBlob(new Blob([json], { type: "application/json" }), "lumen-presets.json")
    if (result === "saved") {
      toast({ type: "success", title: t("presets.presets-panel.presets-exported", { count: userPresets.length }) })
    }
  }

  return (
    <div className="flex flex-col">
      <div
        className={cn(
          "flex items-center gap-1",
          compact ? "order-last justify-end pt-2" : "border-b border-panel-border px-2 py-1.5"
        )}
      >
        {!compact && <span className="flex-1 text-xs font-semibold text-foreground">{t("common.presets")}</span>}
        <Button
          variant="ghost"
          size="sm"
          className={cn("gap-1 text-xs", !compact && "h-6 px-1.5 [&_svg]:size-3.5")}
          onClick={() => setSaveOpen(true)}
        >
          <Plus aria-hidden="true" />
          {t("presets.presets-panel.save")}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className={cn(!compact && "h-6 w-6 [&_svg]:size-3.5")}
          aria-label={t("presets.presets-panel.import-presets-from-file")}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className={cn(!compact && "h-6 w-6 [&_svg]:size-3.5")}
          aria-label={t("presets.presets-panel.export-presets-to-file")}
          disabled={userPresets.length === 0}
          onClick={() => void handleExport()}
        >
          <Download aria-hidden="true" />
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,.xmp,.lrtemplate"
          className="hidden"
          aria-hidden="true"
          tabIndex={-1}
          onChange={e => {
            const file = e.target.files?.[0]
            if (file) void handleImportFile(file)
            e.target.value = ""
          }}
        />
      </div>

      {compact && editingImage && (
        <PresetGallery key={editingImage.id} image={editingImage} userPresets={userPresets} />
      )}

      {!compact && editingImage && (
        <div className="border-b border-panel-border px-2 py-2">
          {/* Fixed-ratio box + overlaid caption: nothing here changes height on
              hover, so the preset list never shifts under the cursor. */}
          <div className="relative flex aspect-3/2 w-full items-center justify-center overflow-hidden rounded bg-black/40">
            {previewUrl ? (
              <img src={previewUrl} alt="" className="h-full w-full object-contain" draggable={false} />
            ) : (
              <span className="px-2 text-center text-xs text-muted-foreground">
                {hovered ? t("history.history-panel.rendering-preview") : t("presets.presets-panel.hover-preset")}
              </span>
            )}
            {hovered && (
              <span className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-linear-to-t from-black/70 to-transparent px-1.5 pb-1 pt-4 text-xs font-medium text-white">
                {hovered.name}
              </span>
            )}
          </div>
        </div>
      )}

      {!compact && (
        <PreviewHoverContext.Provider value={setHovered}>
          <div className="px-1 pb-2">
            <p className="px-1 pt-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t("presets.presets-panel.built-in")}
            </p>
            {builtInGroups.map(([folder, presets]) => (
              <FolderGroup key={folder} folder={folder} presets={presets} deletable={false} />
            ))}

            <p className="px-1 pt-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t("presets.presets-panel.user-presets")}
            </p>
            {userGroups.length === 0 ? (
              <p className="px-2 py-1.5 text-xs text-muted-foreground">
                {t("presets.presets-panel.no-user-presets-yet")}
              </p>
            ) : (
              userGroups.map(([folder, presets]) => (
                <FolderGroup key={folder} folder={folder} presets={presets} deletable />
              ))
            )}
          </div>
        </PreviewHoverContext.Provider>
      )}

      <SavePresetDialog open={saveOpen} onOpenChange={setSaveOpen} />
    </div>
  )
}
