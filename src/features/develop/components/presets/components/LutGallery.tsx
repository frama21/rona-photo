/**
 * Mobile Presets ▸ LUT (UID §8.2): the project's imported LUTs as a filmstrip of the current photo rendered with each
 * one, like the presets gallery. "None" clears the LUT, the last tile imports a new one (applied straight away),
 * long-press removes one from the list, and Intensity appears under the strip while a LUT is applied.
 */

import * as React from "react"
import { Plus } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { importLutFile } from "@/shared/services/catalog"
import { confirmDialog, LookStrip, Slider, SliderField, toast } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import type { ImageRecord } from "@/shared/entities/image-record"
import { LookTile } from "./PresetGallery"
import { usePresetPreviews } from "@/features/develop/components/presets/hooks"
import type { Look } from "@/features/develop/components/presets/types"
import { useEditorStore } from "../../../stores"
import { runForPhoto } from "../../../helpers"
// The develop hooks barrel reaches back here through the panels (useWarmPanels), so this takes the shared hook.
import { useScrubPair } from "@/shared/hooks"
import { NONE } from "@/features/develop/components/presets/constants"
import { applyLut } from "@/features/develop/components/presets/helpers"

export function LutGallery(): React.JSX.Element | null {
  const id = useEditorStore(s => s.editingImageId)
  const image = useAppStore(s => {
    return id ? s.catalog.images.find(i => i.id === id) : undefined
  })
  return image ? <LutStrip image={image} /> : null
}

function LutStrip({ image }: Readonly<{ image: ImageRecord }>): React.JSX.Element {
  const t = useT()
  const luts = useAppStore(s => s.catalog.luts)
  const lut = useEditorStore(s => s.editSettings.lut)
  const { beginInteraction, endInteraction } = useEditorStore.getState()
  const scrub = useScrubPair(beginInteraction, endInteraction)
  const fileInputRef = React.useRef<HTMLInputElement>(null)

  const looks = React.useMemo<Look[]>(
    () => [
      {
        id: NONE,
        name: t("develop.lut-panel.none"),
        settings: { lut: { enabled: false, fileName: null, intensity: 100 } }
      },
      ...luts.map(fileName => ({
        id: fileName,
        name: fileName.replace(/\.(cube|3dl)$/i, ""),
        settings: { lut: { enabled: true, fileName, intensity: 100 } }
      }))
    ],
    [luts, t]
  )
  const urls = usePresetPreviews(image, looks, "lut")

  const appliedId = lut.enabled && lut.fileName ? lut.fileName : NONE

  /**
   * Imports a picked LUT file and applies it.
   * @param file - The .cube or .3dl file.
   */
  const handleFile = async (file: File): Promise<void> => {
    try {
      await runForPhoto(useEditorStore.getState().editingImageId, () => importLutFile(file), applyLut)
    } catch {
      toast({
        type: "error",
        title: t("develop.lut-panel.invalid-lut-file"),
        description: t("develop.lut-panel.could-not-parse", { file: file.name })
      })
    }
  }

  /**
   * Removes a LUT from the list after a confirmation.
   * @param fileName - The LUT.
   */
  const confirmRemove = async (fileName: string): Promise<void> => {
    const ok = await confirmDialog({
      title: t("develop.lut-panel.confirm-remove", { file: fileName }),
      confirmLabel: t("common.remove"),
      destructive: true
    })
    if (!ok) return
    useAppStore.getState().catalog.removeLut(fileName)
    if (lut.fileName === fileName) applyLut(null)
  }

  return (
    <div>
      <input
        ref={fileInputRef}
        type="file"
        accept=".cube,.3dl"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        onChange={e => {
          const file = e.target.files?.[0]
          if (file) void handleFile(file)
          e.target.value = ""
        }}
      />
      <LookStrip label={t("common.lut")}>
        {looks.map(look => (
          <div key={look.id} className="animate-fade-in shrink-0">
            <LookTile
              name={look.name}
              url={urls[look.id]}
              applied={look.id === appliedId}
              onApply={() => applyLut(look.id === NONE ? null : look.id)}
              onLongPress={look.id === NONE ? undefined : () => confirmRemove(look.id)}
            />
          </div>
        ))}
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="group flex w-21 shrink-0 flex-col items-center gap-1 rounded-md focus-visible:outline-none"
        >
          <span className="flex size-21 items-center justify-center rounded-md border border-dashed border-border-strong text-fg-muted transition-[border-color,color,scale] duration-(--dur-base) group-hover:text-foreground group-focus-visible:ring-2 group-focus-visible:ring-ring group-active:scale-95">
            <Plus className="size-5" aria-hidden="true" />
          </span>
          <span className="w-full truncate text-center text-xs text-muted-foreground">
            {t("develop.lut-panel.import")}
          </span>
        </button>
      </LookStrip>
      {luts.length === 0 && (
        <p className="mt-1 text-xs text-muted-foreground">{t("develop.lut-panel.no-lut-imported")}</p>
      )}
      {lut.enabled && lut.fileName && (
        <div key={lut.fileName} className="animate-sub-in mt-1">
          <SliderField
            label={t("common.intensity")}
            value={<span className="text-xs tabular-nums text-muted-foreground">{lut.intensity}</span>}
          >
            <Slider
              aria-label={t("common.intensity")}
              min={0}
              max={100}
              step={1}
              value={[lut.intensity]}
              onScrubChange={scrub}
              onValueChange={([v]) => useEditorStore.getState().setAdjustment("lut.intensity", v)}
              onValueCommit={() => useEditorStore.getState().commitHistory("LUT Intensity")}
            />
          </SliderField>
        </div>
      )}
    </div>
  )
}
