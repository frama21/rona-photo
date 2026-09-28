/** Mobile presets gallery (UID §8.2): folder chips over a filmstrip of the current photo rendered with each preset. */

import * as React from "react"
import { useAppStore } from "@/app/stores"
import { renderSignature, type ImageRecord } from "@/shared/entities/image-record"
import { BUILT_IN_PRESETS, type Preset } from "@/shared/entities/preset"
import { cn } from "@/shared/helpers/cn.helper"
import { useImageGestures } from "@/shared/hooks/use-image-gestures.hook"
import { ChipTabs } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../stores/editor.store"
import {
  groupByFolder,
  confirmDeletePreset
} from "@/modules/develop/components/presets/helpers/preset-gallery.helper"
import { usePresetPreviews } from "@/modules/develop/components/presets/hooks/use-preset-previews.hook"

/**
 * One gallery tile: the rendered look and its name. Tap applies; long-press runs `onLongPress` (delete) when given.
 */
export function LookTile({
  name,
  url,
  applied,
  onApply,
  onLongPress
}: Readonly<{
  name: string
  url: string | undefined
  applied: boolean
  onApply: () => void
  onLongPress?: () => void
}>): React.JSX.Element {
  const ref = React.useRef<HTMLButtonElement>(null)
  const longPressed = React.useRef(false)

  // Long-press (Lightroom mobile's gesture) must not also apply the look on release.
  useImageGestures(
    ref,
    {
      onLongPress: () => {
        longPressed.current = true
        onLongPress?.()
      }
    },
    !!onLongPress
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
        {name}
      </span>
    </button>
  )
}

function PresetStrip({
  image,
  presets,
  appliedId,
  onApply
}: Readonly<{
  image: ImageRecord
  presets: Preset[]
  appliedId: string | null
  onApply: (id: string) => void
}>): React.JSX.Element {
  const t = useT()
  const urls = usePresetPreviews(image, presets)
  return (
    <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto p-1">
      {presets.map(p => (
        <LookTile
          key={p.id}
          name={p.name}
          url={urls[p.id]}
          applied={p.id === appliedId}
          onApply={() => onApply(p.id)}
          onLongPress={p.category === "user" ? () => confirmDeletePreset(p, t) : undefined}
        />
      ))}
    </div>
  )
}

/** Mobile presets (UID §8.2): folder chips over a filmstrip of the current photo rendered with each preset. */
export function PresetGallery({
  image,
  userPresets
}: Readonly<{
  image: ImageRecord
  userPresets: Preset[]
}>): React.JSX.Element {
  const t = useT()
  // The ring marks the tapped preset only while the photo still looks exactly as it left it (undo or a slider clears it).
  const [applied, setApplied] = React.useState<{ id: string; sig: string } | null>(null)
  const appliedId = applied?.sig === renderSignature(image) ? applied.id : null
  const all = React.useMemo(() => [...BUILT_IN_PRESETS, ...userPresets], [userPresets])
  const folders = React.useMemo(() => groupByFolder(all), [all])
  /**
   * Applies a preset to the photo and remembers it as applied.
   * @param id - The preset id.
   */
  const apply = (id: string): void => {
    useEditorStore.getState().applyPresetToCurrent(id)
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
