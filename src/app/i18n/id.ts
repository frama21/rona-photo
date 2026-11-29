/**
 * The whole Indonesian catalogue: shared, app and every module's part, merged into one chunk (the parts partition the
 * keys; `pnpm check:i18n` rejects a duplicate). Loaded through `catalogues` below, never imported by a screen.
 */
import type { Catalogue } from "@/shared/i18n"
import { id as shared } from "@/shared/i18n/locales/id"
import { id as app } from "./messages/id"
import { id as welcome } from "@/modules/welcome/i18n/id"
import { id as library } from "@/modules/library/i18n/id"
import { id as develop } from "@/modules/develop/i18n/id"
import { id as settings } from "@/modules/settings/i18n/id"
import { id as importPhotos } from "@/modules/import/i18n/id"
import { id as exportPhotos } from "@/modules/export/i18n/id"
import { id as diagnostics } from "@/modules/diagnostics/i18n/id"
import { id as shortcutsHelp } from "@/modules/shortcuts-help/i18n/id"
import { id as suiteWorkflow } from "@/modules/suite-workflow/i18n/id"
import { id as enhance } from "@/modules/enhance/i18n/id"
import { id as presetSync } from "@/modules/preset-sync/i18n/id"

export const id: Catalogue = {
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
