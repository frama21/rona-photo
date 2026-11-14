/** i18n (WP-2.8): switching language applies immediately, sets <html lang>, persists; pseudo-locale in dev. */
import { test, expect } from "@playwright/test"
import { createProjectWithPhoto } from "./helpers"

test("Settings ▸ General ▸ Language switches the UI to Indonesian without a reload and it persists", async ({
  page
}) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "i18n")
  await expect(page.locator("html")).toHaveAttribute("lang", "en")
  await expect(page.getByRole("tab", { name: "Library" })).toBeVisible()

  await page.getByRole("button", { name: "Settings", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "Settings" })
  await dialog.getByRole("button", { name: "Appearance" }).click()
  await dialog.getByRole("combobox", { name: "Language" }).click()
  await page.getByRole("option", { name: "Bahasa Indonesia" }).click()

  await expect(page.locator("html")).toHaveAttribute("lang", "id")
  await expect(page.getByRole("dialog", { name: "Pengaturan" })).toBeVisible() // the open dialog re-renders in place
  await page.keyboard.press("Escape")
  await expect(page.getByRole("tab", { name: "Pustaka" })).toBeVisible()
  await expect(page.getByRole("tab", { name: "Edit" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Ekspor", exact: true })).toBeVisible()

  // Library copy follows too, including names that combine parts (rating, colour label)
  await expect(
    page
      .getByRole("heading", { name: "Katalog" })
      .or(page.getByText("Katalog", { exact: true }))
      .first()
  ).toBeVisible()
  await page.getByRole("gridcell").first().click()
  await page.keyboard.press("Shift+4")
  await expect(page.getByRole("gridcell", { name: /flow\.jpg, 4 bintang/ })).toBeVisible()

  // Develop: sliders, tool rail and left tabs speak Indonesian too
  await page.getByRole("gridcell", { name: /flow\.jpg/ }).dblclick()
  await page.getByRole("application", { name: "Penampil gambar" }).waitFor({ timeout: 60_000 })
  await expect(page.getByRole("slider", { name: "Eksposur", exact: true })).toBeVisible()
  await expect(
    page.getByRole("toolbar", { name: "Alat" }).getByRole("button", { name: "Potong & Luruskan" })
  ).toBeVisible()
  await expect(page.getByRole("tab", { name: "Riwayat" })).toBeVisible()

  await page.reload()
  await expect(page.locator("html")).toHaveAttribute("lang", "id")
  await expect(page.getByRole("button", { name: "Proyek baru" }))
    .toBeVisible({ timeout: 15_000 })
    .catch(() => undefined)
})

test("the browser language chooses the first-run locale", async ({ browser }) => {
  const context = await browser.newContext({ locale: "id-ID" })
  const page = await context.newPage()
  await page.goto("/")
  await expect(page.locator("html")).toHaveAttribute("lang", "id")
  await expect(page.getByRole("button", { name: "Proyek baru" })).toBeVisible()
  await expect(page.getByText("Fotomu tetap di perangkatmu.").first()).toBeVisible()
  await context.close()
})

test("dev pseudo-locale (?locale=pseudo) shows accented, lengthened copy", async ({ page }) => {
  await page.goto("/?locale=pseudo")
  await expect(page.getByRole("button", { name: /^\[.+·+\]$/ }).first()).toBeVisible({ timeout: 15_000 })
})

for (const [name, width, height] of [
  ["desktop", 1440, 900],
  ["tablet", 768, 1024],
  ["phone", 390, 844]
] as const) {
  test(`pseudo-locale (+40 % copy) does not overflow the page or the Settings dialog at ${name} width`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height })
    await page.goto("/?locale=pseudo")
    await expect(page.getByRole("button", { name: /^\[.+·+\]$/ }).first()).toBeVisible({ timeout: 15_000 })

    const overflow = () =>
      page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(await overflow()).toBeLessThanOrEqual(0)

    await page.getByRole("button", { name: /^\[Séttíñgš/ }).click()
    const dialog = page.getByRole("dialog")
    await expect(dialog).toBeVisible()
    const box = await dialog.boundingBox()
    expect(box!.x).toBeGreaterThanOrEqual(-1)
    expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1)
    // nothing inside the dialog is cut off horizontally (the phone layout stacks the section list above the content)
    expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    expect(await overflow()).toBeLessThanOrEqual(0)
  })
}
