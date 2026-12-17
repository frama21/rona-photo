// Preloaded by bunfig.toml after vite-syntax.ts, so the Vite-only spellings in the app code already load.
// jest-dom is not here: it pulls in @testing-library/dom, which must be loaded after the DOM exists (see dom.ts).
import { registerCatalogues, setLocale } from "@/shared/i18n"
import { i18nSetup } from "@/app/i18n"

// Components read copy through t(): load the English catalogue once for every test file.
registerCatalogues(i18nSetup)
await setLocale("en")
