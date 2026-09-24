/** Mobile presets gallery (UID §8.2): folder chips over a filmstrip of the current photo rendered with each preset. */
import * as React from "react"
import { useAppStore } from "@shared/store"
import { applyPartialSettings } from "@engine/domain/edit-settings"
import { renderSignature, type ImageRecord } from "@engine/domain/image-record"
import { BUILT_IN_PRESETS, type Preset } from "@engine/domain/preset"
import { renderSettingsPreview } from "@features/catalog"
import { cn } from "@shared/lib/cn"
import { useImageGestures } from "@shared/lib/gestures"
import { ChipTabs, toast } from "@shared/ui"
import { useT } from "@shared/i18n"

/**
 * Groups presets by folder, in first-seen order.
 * @param presets - The presets.
 * @returns Folder name and presets pairs.
 */
export function groupByFolder(presets: Preset[]): Array<[string, Preset[]]> {
  const groups = new Map<string, Preset[]>()
  for (const preset of presets) {
    const folder = preset.folder || "Uncategorized"
    const list = groups.get(folder)
    if (list) list.push(preset)
    else groups.set(folder, [preset])
  }
  return [...groups.entries()]
}

/** Gallery tile renders: 84 css px tiles at up to 3× DPR. */
const TILE_PX = 240
/** Settings that stop changing for this long trigger a gallery refresh (the old tiles stay up meanwhile). */
const REFRESH_DEBOUNCE_MS = 400
const TILE_CACHE_MAX = 80
/** `${imageId}:${presetId}:${renderSignature}` → JPEG data URL; survives reopening the Presets tab. */
const tileCache = new Map<string, string>()

/**
 * Renders the photo with each preset, one at a time in strip order, so the shared preview renderer never builds a
 * backlog; a new photo, folder or edit abandons the walk. Cached tiles show at once.
 * ponytail: strip order, not visibility order — prioritise visible tiles (IntersectionObserver) if folders ever hold
 * hundreds of presets.
 * @param image - The photo.
 * @param presets - The presets in the strip.
 * @returns Preview URL per preset id.
 */
function usePresetPreviews(image: ImageRecord, presets: Preset[]): Record<string, string> {
  const [urls, setUrls] = React.useState<Record<string, string>>({})
  const firstRun = React.useRef(true)

  React.useEffect(() => {
    const sig = renderSignature(image)
    /**
     * Cache key for a preset preview of this photo and edit state.
     * @param p - The preset.
     * @returns The key.
     */
    const keyOf = (p: Preset): string => `${image.id}:${p.id}:${sig}`
    const cached: Record<string, string> = {}
    for (const p of presets) {
      const url = tileCache.get(keyOf(p))
      if (url) cached[p.id] = url
    }
    setUrls(prev => ({ ...prev, ...cached }))

    let cancelled = false
    const timer = window.setTimeout(
      async () => {
        for (const p of presets) {
          if (cancelled) return
          const key = keyOf(p)
          if (tileCache.has(key)) continue
          const merged = applyPartialSettings(image.editSettings, p.settings)
          const url = await renderSettingsPreview(image, merged, image.masks, TILE_PX)
          if (cancelled) return
          if (!url) continue
          tileCache.set(key, url)
          if (tileCache.size > TILE_CACHE_MAX) tileCache.delete(tileCache.keys().next().value as string)
          setUrls(prev => ({ ...prev, [p.id]: url }))
        }
      },
      firstRun.current ? 0 : REFRESH_DEBOUNCE_MS
    )
    firstRun.current = false
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [image, presets])

  return urls
}

function PresetTile({
  preset,
  url,
  applied,
  onApply
}: {
  preset: Preset
  url: string | undefined
  applied: boolean
  onApply: () => void
}): React.JSX.Element {
  const t = useT()
  const ref = React.useRef<HTMLButtonElement>(null)
  const longPressed = React.useRef(false)
  const deletable = preset.category === "user"

  /** Deletes this user preset after a confirmation. */
  const confirmDelete = (): void => {
    if (!window.confirm(t("presets.presets-panel.confirm-delete", { name: preset.name }))) return
    useAppStore.getState().catalog.deletePreset(preset.id)
    toast({ type: "info", title: t("presets.presets-panel.preset-deleted", { name: preset.name }) })
  }
  // Long-press a user preset to delete it (Lightroom mobile's gesture); the release must not also apply it.
  useImageGestures(
    ref,
    {
      onLongPress: () => {
        longPressed.current = true
        confirmDelete()
      }
    },
    deletable
  )

  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={applied}
      onClick={() => {
        if (longPressed.current) {
          longPressed.current = false
          return
        }
        onApply()
      }}
      onContextMenu={e => e.preventDefault()}
      className="group flex w-21 shrink-0 flex-col items-center gap-1 rounded-md focus-visible:outline-none"
    >
      <span
        className={cn(
          "relative block size-21 overflow-hidden rounded-md bg-black/40 ring-2 ring-transparent transition-[box-shadow,scale] duration-(--dur-base) ease-out group-focus-visible:ring-ring group-active:scale-95",
          applied && "ring-accent"
        )}
      >
        {url ? (
          <img src={url} alt="" draggable={false} className="animate-fade-in size-full object-cover" />
        ) : (
          <span className="absolute inset-0 animate-pulse bg-surface-hover" aria-hidden="true" />
        )}
      </span>
      <span
        className={cn(
          "w-full truncate text-center text-xs",
          applied ? "font-medium text-foreground" : "text-muted-foreground"
        )}
      >
        {preset.name}
      </span>
    </button>
  )
}

function PresetStrip({
  image,
  presets,
  appliedId,
  onApply
}: {
  image: ImageRecord
  presets: Preset[]
  appliedId: string | null
  onApply: (id: string) => void
}): React.JSX.Element {
  const urls = usePresetPreviews(image, presets)
  return (
    <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto p-1">
      {presets.map(p => (
        <PresetTile
          key={p.id}
          preset={p}
          url={urls[p.id]}
          applied={p.id === appliedId}
          onApply={() => onApply(p.id)}
        />
      ))}
    </div>
  )
}

/** Mobile presets (UID §8.2): folder chips over a filmstrip of the current photo rendered with each preset. */
export function PresetGallery({
  image,
  userPresets
}: {
  image: ImageRecord
  userPresets: Preset[]
}): React.JSX.Element {
  const t = useT()
  // The ring marks the tapped preset only while the photo still looks exactly as it left it (undo or a slider clears it).
  const [applied, setApplied] = React.useState<{ id: string; sig: string } | null>(null)
  const appliedId = applied && applied.sig === renderSignature(image) ? applied.id : null
  const all = React.useMemo(() => [...BUILT_IN_PRESETS, ...userPresets], [userPresets])
  const folders = React.useMemo(() => groupByFolder(all), [all])
  /**
   * Applies a preset to the photo and remembers it as applied.
   * @param id - The preset id.
   */
  const apply = (id: string): void => {
    const st = useAppStore.getState()
    st.editor.applyPresetToCurrent(id)
    const after = useAppStore.getState().catalog.images.find(i => i.id === image.id)
    setApplied(after ? { id, sig: renderSignature(after) } : null)
  }
  /**
   * The tile strip for a list of presets.
   * @param presets - The presets.
   * @returns The strip.
   */
  const strip = (presets: Preset[]): React.ReactNode => (
    <PresetStrip image={image} presets={presets} appliedId={appliedId} onApply={apply} />
  )
  return (
    <ChipTabs
      aria-label={t("common.presets")}
      tabs={[
        { value: "\0all", label: t("presets.presets-panel.all"), content: strip(all) },
        ...folders.map(([folder, presets]) => ({ value: folder, label: folder, content: strip(presets) }))
      ]}
    />
  )
}
