import { useEffect } from "react"
import { on } from "@/shared/events"
import { useT } from "@/shared/i18n"
import { describeMark } from "../helpers/describe-mark.helpers"
import { showAction } from "../services/action-hud.service"

/** Confirms every rating, flag and colour label change in the HUD, whatever set it. */
export function usePhotoMarkHud(): void {
  const t = useT()
  useEffect(
    () =>
      on("photo-marked", mark => {
        if (mark.ids.length > 0) showAction(describeMark(mark, t))
      }),
    [t]
  )
}
