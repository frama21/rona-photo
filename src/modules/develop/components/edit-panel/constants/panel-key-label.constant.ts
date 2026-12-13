import type { PanelKey } from "@/shared/entities/edit-settings/index"
import type { MessageKey } from "@/shared/i18n/index"

/** Message key of each edit panel's name (kept apart from the panel registry so it can be imported anywhere). */
export const PANEL_KEY_MESSAGES: Record<PanelKey, MessageKey> = {
  light: "develop.panel.light",
  color: "common.color",
  colorGrading: "develop.panel.colorgrading",
  hsl: "develop.panel.hsl",
  effects: "develop.panel.effects",
  detail: "common.detail",
  optics: "develop.panel.optics",
  geometry: "develop.panel.geometry",
  crop: "develop.panel.crop",
  retouch: "common.healing",
  lut: "common.lut"
}
