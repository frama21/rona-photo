/**
 * The whole English catalogue: shared, app and every module's part, merged into one chunk (the parts partition the
 * keys; `pnpm check:i18n` rejects a duplicate). Loaded through `catalogues` below, never imported by a screen.
 */
import type { Catalogue } from "@/shared/i18n"
import { en as shared } from "@/shared/i18n/locales/en"
import { en as app } from "./messages/en"
import { en as welcome } from "@/features/welcome/i18n/en"
import { en as library } from "@/features/library/i18n/en"
import { en as develop } from "@/features/develop/i18n/en"
import { en as settings } from "@/features/settings/i18n/en"
import { en as importPhotos } from "@/features/import/i18n/en"
import { en as exportPhotos } from "@/features/export/i18n/en"
import { en as diagnostics } from "@/features/diagnostics/i18n/en"
import { en as shortcutsHelp } from "@/features/shortcuts-help/i18n/en"
import { en as suiteWorkflow } from "@/features/suite-workflow/i18n/en"
import { en as enhance } from "@/features/enhance/i18n/en"
import { en as presetSync } from "@/features/preset-sync/i18n/en"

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
