/**
 * Mobile Edit ▸ Profile (UID §8.2): the camera profiles (ADR-0023) as a filmstrip of the current photo rendered with
 * each one, like the presets gallery, with the profile Amount under the strip. Only PV2 RAWs have a profile.
 */

import * as React from "react"
import { useAppStore } from "@/app/stores"
import { CAMERA_PROFILE_IDS, type CameraProfileId } from "@/shared/entities/edit-settings"
import { isPv2Raw, type ImageRecord } from "@/shared/entities/image-record"
import { useT } from "@/shared/i18n"
import { LookStrip } from "@/shared/components/ui"
import { LookTile } from "./PresetGallery"
import { usePresetPreviews } from "@/features/develop/components/presets/hooks/usePresetPreviews"
import type { Look } from "@/features/develop/components/presets/types/preset-gallery.types"
import { useEditorStore } from "../../../stores/editor.store"
import { AdjustmentSlider } from "../../edit-panel/components/AdjustmentSlider"
import { PROFILE_AMOUNT_META, PROFILE_LABEL_KEYS } from "../../edit-panel/constants/profile-selector.constants"
import { profileLabelKey } from "../../edit-panel/helpers/profile-selector.helpers"

export function ProfileGallery(): React.JSX.Element | null {
  const t = useT()
  const id = useEditorStore(s => s.editingImageId)
  const image = useAppStore(s => (id ? s.catalog.images.find(i => i.id === id) : undefined))
  if (!image) return null
  if (!isPv2Raw(image)) return <p className="text-xs text-muted-foreground">{t("develop.profile.raw-only")}</p>
  return <ProfileStrip image={image} />
}

function ProfileStrip({ image }: Readonly<{ image: ImageRecord }>): React.JSX.Element {
  const t = useT()
  const current = useEditorStore(s => s.editSettings.cameraProfile)
  // Each tile is the photo as it is now with only the profile swapped: the current Amount stays, so it matches what
  // choosing the profile gives (ADR-0030).
  const looks = React.useMemo<Look[]>(
    () =>
      CAMERA_PROFILE_IDS.map(p => ({
        id: p,
        name: t(profileLabelKey(p, image.editSettings.cameraProfile.match)),
        settings: { cameraProfile: { ...image.editSettings.cameraProfile, id: p } }
      })),
    [image.editSettings.cameraProfile, t]
  )
  const urls = usePresetPreviews(image, looks, "profile")

  /**
   * Switches profile (one labelled undo step).
   * @param next - The chosen profile id.
   */
  const choose = (next: CameraProfileId): void => {
    if (next === current.id) return
    const editor = useEditorStore.getState()
    editor.setAdjustment("cameraProfile.id", next)
    editor.commitHistory(`Profile ${t(PROFILE_LABEL_KEYS[next])}`)
  }

  return (
    <div>
      <LookStrip label={t("develop.profile.label")}>
        {looks.map(look => (
          <LookTile
            key={look.id}
            name={look.name}
            url={urls[look.id]}
            applied={look.id === current.id}
            onApply={() => choose(look.id as CameraProfileId)}
          />
        ))}
      </LookStrip>
      <div className="mt-1">
        <AdjustmentSlider
          label={t("develop.profile.amount")}
          historyLabel="Profile Amount"
          path="cameraProfile.amount"
          meta={PROFILE_AMOUNT_META}
        />
      </div>
    </div>
  )
}
