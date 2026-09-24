import "@testing-library/jest-dom"
import { setLocale } from "@/shared/i18n"

// Components read copy through t(): load the English catalogue once for every test file.
await setLocale("en")
