import "@testing-library/jest-dom/vitest"
import { registerCatalogues, setLocale } from "@/shared/i18n"
import { i18nSetup } from "@/app/i18n"

// Components read copy through t(): load the English catalogue once for every test file.
registerCatalogues(i18nSetup)
await setLocale("en")
