import "@testing-library/jest-dom/vitest"
import { registerCatalogues, setLocale } from "@/shared/i18n"
import { catalogues } from "@/app/i18n"

// Components read copy through t(): load the English catalogue once for every test file.
registerCatalogues(catalogues)
await setLocale("en")
