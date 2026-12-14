import type { MaskHandle } from "@/shared/entities/masks"
import type { MessageKey } from "@/shared/i18n"

export const LABELS: Record<MaskHandle, MessageKey> = {
  start: "develop.mask-handles.start",
  end: "develop.mask-handles.end",
  center: "develop.mask-handles.center",
  rx: "develop.mask-handles.radius-x",
  ry: "develop.mask-handles.radius-y"
}
