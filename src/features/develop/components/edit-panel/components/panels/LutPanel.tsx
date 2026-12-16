import { useRef } from "react"
import { FileUp, X } from "lucide-react"
import { importLutFile } from "@/shared/services/catalog"
import { Button, toast, IconTooltip } from "@/shared/components/ui"
import { AdjustmentSlider } from "../AdjustmentSlider"
import { ResetPanelButton } from "./PanelChrome"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../../stores"
import { runForPhoto } from "../../../../helpers"
import { INTENSITY_META } from "../../constants/lut-panel.constants"
import { applyLut } from "../../../presets/helpers/lut-gallery.helpers"

/** Desktop LUT section (under the Presets list); mobile uses the Presets ▸ LUT gallery instead. */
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
      await runForPhoto(useEditorStore.getState().editingImageId, () => importLutFile(file), applyLut)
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
    applyLut(null)
  }

  return (
    <div>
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
          variant="outlined"
          size="small"
          className="h-7 min-w-0 flex-1 text-xs"
          onClick={() => fileInputRef.current?.click()}
        >
          <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
          {t("develop.lut-panel.import-lut-cube-3dl")}
        </Button>
        <ResetPanelButton panel="lut" />
      </div>
      {lut.fileName ? (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-sm bg-surface-hover px-2 py-1.5">
          <span className="truncate text-xs text-foreground" title={lut.fileName}>
            {lut.fileName}
          </span>
          <IconTooltip label={t("develop.lut-panel.remove", { file: lut.fileName })}>
            <button
              type="button"
              aria-label={t("develop.lut-panel.remove", { file: lut.fileName })}
              onClick={removeLut}
              className="shrink-0 rounded-sm p-0.5 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </IconTooltip>
        </div>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">{t("develop.lut-panel.no-lut-imported")}</p>
      )}
      <div className="mt-2">
        <AdjustmentSlider
          label={t("common.intensity")}
          historyLabel="LUT Intensity"
          path="lut.intensity"
          disabled={!lut.fileName}
          meta={INTENSITY_META}
        />
      </div>
    </div>
  )
}
