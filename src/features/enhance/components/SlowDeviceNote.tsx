import { isSlowDevice } from "@/shared/helpers/device.helpers"
import { useT } from "@/shared/i18n"

/** A warning that the run may take a while on this device. */
export function SlowDeviceNote() {
  const t = useT()
  if (!isSlowDevice()) return null
  return <p className="text-xs text-muted-foreground">{t("ai.enhancement-dialog.this-device-may-take")}</p>
}
