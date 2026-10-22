/**
 * Desktop Edit ▸ Profile (ADR-0023): the camera profiles as a list with a hover preview of the photo in each, like the
 * desktop presets list, and the profile Amount below. Only PV2 RAWs have a profile.
 */

import * as React from "react"
import { useAppStore } from "@/app/stores"
import { CAMERA_PROFILE_IDS, type CameraProfileId } from "@/shared/entities/edit-settings"
import { isPv2Raw, type ImageRecord } from "@/shared/entities/image-record"
import { cn } from "@/shared/helpers/cn.helper"
import { useT } from "@/shared/i18n"
import type { Look } from "@/modules/develop/components/presets/types/preset-gallery.types"
import { useEditorStore } from "../../../stores/editor.store"
import { AdjustmentSlider } from "../../edit-panel/ui/AdjustmentSlider"
import { PROFILE_AMOUNT_META, PROFILE_LABEL_KEYS } from "../../edit-panel/constants/profile-selector.constant"
import { profileLabelKey } from "../../edit-panel/helpers/profile-selector.helper"
import { HoverPreview } from "./HoverPreview"

export function ProfilePanel(): React.JSX.Element | null {
  const t = useT()
  const id = useEditorStore(s => s.editingImageId)
  const image = useAppStore(s => (id ? s.catalog.images.find(i => i.id === id) : undefined))
  if (!image) return null
  if (!isPv2Raw(image)) return <p className="text-xs text-muted-foreground">{t("develop.profile.raw-only")}</p>
  return <ProfileList image={image} />
}

function ProfileList({ image }: Readonly<{ image: ImageRecord }>): React.JSX.Element {
  const t = useT()
  const current = useEditorStore(s => s.editSettings.cameraProfile)
  const [hovered, setHovered] = React.useState<Look | null>(null)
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
      <div className="-mx-2">
        <HoverPreview image={image} hovered={hovered} idleText={t("develop.profile.hover")} />
      </div>
      <div className="flex flex-col py-1" onMouseLeave={() => setHovered(null)}>
        {looks.map(look => (
          <button
            key={look.id}
            type="button"
            aria-pressed={look.id === current.id}
            onClick={() => choose(look.id as CameraProfileId)}
            onMouseEnter={() => setHovered(look)}
            onFocus={() => setHovered(look)}
            className={cn(
              "min-h-7 truncate rounded px-2 py-1 text-left text-xs hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              look.id === current.id ? "bg-surface-hover font-medium text-foreground" : "text-foreground"
            )}
          >
            {look.name}
          </button>
        ))}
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
