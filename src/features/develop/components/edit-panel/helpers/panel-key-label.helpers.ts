import type { PanelKey } from "@/shared/entities/edit-settings"
import type { t as Translate } from "@/shared/i18n"
import { PANEL_KEY_MESSAGES } from "@/features/develop/components/edit-panel/constants/panel-key-label.constants"

/**
 * The translated name of an edit panel (settings keys stay English; screens show this).
 * @param t - The translate function.
 * @param panel - The panel key.
 * @returns The label in the active language.
 */
export function panelKeyLabel(t: typeof Translate, panel: PanelKey): string {
  return t(PANEL_KEY_MESSAGES[panel])
}
