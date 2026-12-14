/**
 * No English left in the Indonesian UI (SRS-I18-001/005, TC-114/117): switch to Indonesian, visit the screens and
 * dialogs, and fail if any visible text or accessible name equals an English catalogue message whose Indonesian
 * translation differs — i.e. a string that has a translation but is not being used. (Copy that is not in the catalogue
 * at all is caught statically by check-i18n-literals.)
 */
import { test, expect, type Page } from "@playwright/test"
import { globSync, readFileSync } from "node:fs"
import { createProjectWithPhoto } from "./helpers"

/** Every message of one locale, read from all `locales/<locale>.ts` parts (ADR-0053). */
function messages(locale: "en" | "id"): Record<string, string> {
  const out: Record<string, string> = {}
  for (const file of globSync(`src/**/locales/${locale}.ts`))
    for (const m of readFileSync(file, "utf8").matchAll(/^\s*"([^"]+)":\s*(?:\n\s*)?"((?:[^"\\]|\\.)*)"/gm))
      out[m[1]] = JSON.parse(`"${m[2]}"`)
  return out
}
const en = messages("en")
const id = messages("id")
/** English text → key, for messages that were translated into something different (params and one-word ones skipped). */
const ENGLISH = Object.entries(en)
  .filter(([k, v]) => id[k] !== v && !/[{}]/.test(v) && v.length >= 5)
  .map(([, v]) => v)
// the same English word can legitimately be another key's Indonesian text (e.g. "Edit"): drop those
const INDONESIAN = new Set(Object.values(id))
const LEAKABLE = new Set(ENGLISH.filter(v => !INDONESIAN.has(v)))

async function visibleTexts(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = []
    document.querySelectorAll("body *").forEach(el => {
      for (const a of ["aria-label", "title", "placeholder", "alt"]) {
        const v = el.getAttribute(a)
        if (v) out.push(v)
      }
      // The announcer's hidden live regions hold the last announcement, made before the switch to Indonesian.
      if (el.closest(".sr-only[aria-live]")) return
      el.childNodes.forEach(n => {
        if (n.nodeType === 3 && n.textContent?.trim()) out.push(n.textContent.trim())
      })
    })
    return out
  })
}

test("Indonesian UI: no untranslated English message on Library, Develop, Settings, Export, Import and Help", async ({
  page
}) => {
  test.setTimeout(240_000)
  await createProjectWithPhoto(page, "leaks")
  await page.getByRole("button", { name: "Settings", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "Settings" })
  await dialog.getByRole("tab", { name: "Appearance" }).click()
  await dialog.getByRole("combobox", { name: "Language" }).click()
  await page.getByRole("option", { name: "Bahasa Indonesia" }).click()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("tab", { name: "Pustaka" })).toBeVisible()

  const leaks = new Map<string, string>()
  const scan = async (where: string) => {
    for (const text of await visibleTexts(page)) if (LEAKABLE.has(text) && !leaks.has(text)) leaks.set(text, where)
  }
  const closeOverlays = async () => {
    await page.keyboard.press("Escape")
    await page.keyboard.press("Escape")
  }

  await scan("library")
  await page
    .getByRole("button", { name: "Impor" })
    .first()
    .click({ timeout: 2000 })
    .catch(() => {})
  await closeOverlays()

  await page.getByRole("gridcell").first().dblclick()
  await page.getByRole("application").first().waitFor({ timeout: 60_000 })
  await scan("develop")
  for (const button of await page.getByRole("toolbar", { name: "Alat" }).getByRole("button").all()) {
    await button.click({ timeout: 1500 }).catch(() => {})
    await scan("develop tool")
    await closeOverlays()
  }
  for (const header of await page.locator('button[aria-expanded="false"]:not([aria-haspopup])').all()) {
    await header.click({ timeout: 800 }).catch(() => {})
    await scan("develop panels")
  }
  await closeOverlays()

  await page.getByRole("button", { name: "Pengaturan", exact: true }).click()
  const settings = page.getByRole("dialog", { name: "Pengaturan" })
  for (const section of await settings.getByRole("tablist").getByRole("tab").all()) {
    await section.click()
    await scan("settings")
  }
  await closeOverlays()

  await page.getByRole("button", { name: "Ekspor", exact: true }).click()
  await scan("export")
  await closeOverlays()
  await page
    .getByRole("button", { name: "Bantuan" })
    .click({ timeout: 2000 })
    .catch(() => {})
  await scan("help")

  expect([...leaks.entries()].map(([text, where]) => `${where}: "${text}"`)).toEqual([])
})
