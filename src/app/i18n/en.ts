/**
 * The whole English catalogue: shared, app and every module's part, merged into one chunk (the parts partition the
 * keys; `pnpm check:i18n` rejects a duplicate). Loaded through `catalogues` below, never imported by a screen.
 */
import type { Catalogue } from "@/shared/i18n"
import { en as shared } from "@/shared/i18n/locales/en"
import { en as app } from "./messages/en"
import { en as welcome } from "@/modules/welcome/i18n/en"
import { en as library } from "@/modules/library/i18n/en"
import { en as develop } from "@/modules/develop/i18n/en"
import { en as settings } from "@/modules/settings/i18n/en"
import { en as importPhotos } from "@/modules/import/i18n/en"
import { en as exportPhotos } from "@/modules/export/i18n/en"
import { en as diagnostics } from "@/modules/diagnostics/i18n/en"
import { en as shortcutsHelp } from "@/modules/shortcuts-help/i18n/en"
import { en as suiteWorkflow } from "@/modules/suite-workflow/i18n/en"
import { en as enhance } from "@/modules/enhance/i18n/en"
import { en as presetSync } from "@/modules/preset-sync/i18n/en"

export const en: Catalogue = {
  ...shared,
  ...app,
  ...welcome,
  ...library,
  ...develop,
  ...settings,
  ...importPhotos,
  ...exportPhotos,
  ...diagnostics,
  ...shortcutsHelp,
  ...suiteWorkflow,
  ...enhance,
  ...presetSync
}
