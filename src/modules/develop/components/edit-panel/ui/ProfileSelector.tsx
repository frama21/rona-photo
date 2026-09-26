import { CAMERA_PROFILE_IDS, type CameraProfileId } from "@/shared/entities/edit-settings"
import { isPv2Raw } from "@/shared/entities/image-record"
import { Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../stores/editor.store"
import { useEditingImage } from "@/modules/develop/hooks/use-editing-image.hook"
import { AdjustmentSlider } from "./AdjustmentSlider"
import { PROFILE_AMOUNT_META, PROFILE_LABEL_KEYS } from "../constants/profile-selector.constant"

/**
 * Camera profile row at the top of the Light panel (ADR-0023): which base curve and look a RAW renders with, and
 * how strongly. Only PV2 RAWs have a profile; other photos show nothing.
 * @returns The profile controls, or null.
 */
export function ProfileSelector(): React.JSX.Element | null {
  const t = useT()
  const image = useEditingImage()
  const id = useEditorStore(s => s.editSettings.cameraProfile.id)
  if (!image || !isPv2Raw(image)) return null

  /**
   * Switches profile (one labelled undo step).
   * @param next - The chosen profile id.
   */
  const choose = (next: string): void => {
    if (next === id) return
    const editor = useEditorStore.getState()
    editor.setAdjustment("cameraProfile.id", next)
    editor.commitHistory(`Profile ${t(PROFILE_LABEL_KEYS[next as CameraProfileId])}`)
  }

  return (
    <div className="mb-2 space-y-1">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor="camera-profile" className="text-xs">
          {t("develop.profile.label")}
        </Label>
        <Select value={id} onValueChange={v => choose(String(v))}>
          <SelectTrigger id="camera-profile" className="h-7 w-40 text-xs" aria-label={t("develop.profile.label")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CAMERA_PROFILE_IDS.map(p => (
              <SelectItem key={p} value={p}>
                {t(PROFILE_LABEL_KEYS[p])}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <AdjustmentSlider
        label={t("develop.profile.amount")}
        historyLabel="Profile Amount"
        path="cameraProfile.amount"
        meta={PROFILE_AMOUNT_META}
      />
    </div>
  )
}
