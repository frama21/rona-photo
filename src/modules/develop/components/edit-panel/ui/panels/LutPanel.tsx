import { useRef } from "react"
import { FileUp, X } from "lucide-react"
import type { ParamMeta } from "@/shared/entities/edit-settings"
import { importLutFile } from "@/shared/services/catalog"
import { Button, toast } from "@/shared/components/ui"
import { AdjustmentSlider } from "../AdjustmentSlider"
import { PanelActions } from "./PanelChrome"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../../stores/editor.store"

const INTENSITY_META: ParamMeta = {
  label: "Intensity", // i18n-ignore: engine meta; the field is labelled with t("common.intensity") below
  min: 0,
  max: 100,
  step: 1,
  decimals: 0,
  defaultValue: 100
}

/** Desktop LUT group (inside Color); mobile uses the Presets ▸ LUT gallery instead. */
export function LutPanel(): React.JSX.Element {
  const t = useT()

  const lut = useEditorStore(s => s.editSettings.lut)
  const fileInputRef = useRef<HTMLInputElement>(null)

  /**
   * Imports a LUT file and applies it (one undo step).
   * @param file - The .cube or .3dl file.
   */
  const handleFile = async (file: File): Promise<void> => {
    try {
      const name = await importLutFile(file)
      const editor = useEditorStore.getState()
      editor.setAdjustment("lut.fileName", name)
      editor.setAdjustment("lut.enabled", true)
      editor.commitHistory(`LUT ${name}`)
    } catch {
      toast({
        type: "error",
        title: t("develop.lut-panel.invalid-lut-file"),
        description: t("develop.lut-panel.could-not-parse", { file: file.name })
      })
    }
  }

  /** Removes the LUT (one undo step). */
  const removeLut = (): void => {
    const editor = useEditorStore.getState()
    editor.setAdjustment("lut.enabled", false)
    editor.setAdjustment("lut.fileName", null)
    editor.commitHistory("Removed LUT")
  }

  return (
    <div>
      <PanelActions panel="lut" />
      <input
        ref={fileInputRef}
        id="lut-file-input"
        name="lut-file-input"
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
      <div className="flex items-center gap-1">
        <Button
          variant="outline"
          size="sm"
          className="h-7 min-w-0 flex-1 text-xs"
          onClick={() => fileInputRef.current?.click()}
        >
          <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
          {t("develop.lut-panel.import-lut-cube-3dl")}
        </Button>
      </div>
      {lut.fileName ? (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-sm bg-surface-hover px-2 py-1.5">
          <span className="truncate text-xs text-foreground" title={lut.fileName}>
            {lut.fileName}
          </span>
          <button
            type="button"
            aria-label={t("develop.lut-panel.remove", { file: lut.fileName })}
            onClick={removeLut}
            className="shrink-0 rounded-sm p-0.5 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">{t("develop.lut-panel.no-lut-imported")}</p>
      )}
      <div className="mt-2">
        <AdjustmentSlider
          label={t("common.intensity")}
          historyLabel="LUT Intensity"
          path="lut.intensity"
          meta={INTENSITY_META}
        />
      </div>
    </div>
  )
}
