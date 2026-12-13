/**
 * The whole Indonesian catalogue: shared, app and every module's part, merged into one chunk (the parts partition the
 * keys; `pnpm check:i18n` rejects a duplicate). Loaded through `catalogues` below, never imported by a screen.
 */
import type { Catalogue } from "@/shared/i18n"
import { id as shared } from "@/shared/i18n/locales/id"
import { id as app } from "./messages/id"
import { id as welcome } from "@/features/welcome/i18n/id"
import { id as library } from "@/features/library/i18n/id"
import { id as develop } from "@/features/develop/i18n/id"
import { id as settings } from "@/features/settings/i18n/id"
import { id as importPhotos } from "@/features/import/i18n/id"
import { id as exportPhotos } from "@/features/export/i18n/id"
import { id as diagnostics } from "@/features/diagnostics/i18n/id"
import { id as shortcutsHelp } from "@/features/shortcuts-help/i18n/id"
import { id as suiteWorkflow } from "@/features/suite-workflow/i18n/id"
import { id as enhance } from "@/features/enhance/i18n/id"
import { id as presetSync } from "@/features/preset-sync/i18n/id"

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
