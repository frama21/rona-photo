/**
 * Path routing (SRS-ARC-011, ADR-0020): Back/Forward between screens, Back closes an overlay first, and a refresh on a
 * project URL reopens the same project and photo instead of returning to Welcome.
 */
import { test, expect } from "@playwright/test"
import { createProjectWithPhoto } from "./helpers"

const LIBRARY = /\/p\/[^/]+\/library$/
const DEVELOP = /\/p\/[^/]+\/develop\/[^/]+$/

test("Back/Forward move between Library and Develop; Back closes an overlay first", async ({ page }) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "nav")
  await expect(page).toHaveURL(LIBRARY)

  await page.getByRole("gridcell").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  await expect(page).toHaveURL(DEVELOP)

  // Overlay open: Back only dismisses it
  await page.getByRole("button", { name: "Settings", exact: true }).click()
  await expect(page.getByRole("dialog")).toBeVisible()
  await page.goBack()
  await expect(page.getByRole("dialog")).toBeHidden()
  await expect(page.getByRole("application", { name: "Image viewer" })).toBeVisible()
  await expect(page).toHaveURL(DEVELOP)

  // No overlay: Back returns to the Library, Forward to Develop again
  await page.goBack()
  await expect(page.getByRole("grid", { name: "Photo grid" })).toBeVisible()
  await expect(page).toHaveURL(LIBRARY)
  await page.goForward()
  await expect(page.getByRole("application", { name: "Image viewer" })).toBeVisible({ timeout: 30_000 })
})

test("a refresh on Library and on Develop reopens the same project and photo", async ({ page }) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "refresh")
  const libraryUrl = page.url()

  await page.reload()
  await expect(page.getByRole("grid", { name: "Photo grid" })).toBeVisible({ timeout: 30_000 })
  await expect(page).toHaveURL(libraryUrl)

  await page.getByRole("gridcell").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  const developUrl = page.url()
  expect(developUrl).toMatch(DEVELOP)

  await page.reload()
  await expect(page.getByRole("application", { name: "Image viewer" })).toBeVisible({ timeout: 60_000 })
  await expect(page).toHaveURL(developUrl)
})

test("an unknown project URL goes to Welcome with a notice", async ({ page }) => {
  await page.goto("/p/no-such-project/library")
  await expect(page.getByRole("button", { name: /new project/i })).toBeVisible()
  await expect(page).toHaveURL(/\/welcome$/)
  await expect(page.getByText(/project could not be/i)).toBeVisible()
})

test("an old hash deep link and the bare root open Welcome", async ({ page }) => {
  await page.goto("/#/develop")
  await expect(page.getByRole("button", { name: /new project/i })).toBeVisible()
  await expect(page).toHaveURL(/\/welcome$/)
  await page.goto("/")
  await expect(page).toHaveURL(/\/welcome$/)
})

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test("Back closes Develop's bottom sheet first and stays on the photo", async ({ page }) => {
    test.setTimeout(120_000)
    await createProjectWithPhoto(page, "sheet")
    await page.getByRole("gridcell").first().click()
    await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
    await expect(page).toHaveURL(DEVELOP)

    await page.getByRole("button", { name: "Edit", exact: true }).click()
    const sheet = page.getByRole("region", { name: "Adjustments" })
    await expect(sheet).toBeVisible()
    await page.goBack()
    await expect(sheet).toBeHidden()
    await expect(page).toHaveURL(DEVELOP)
    await expect(page.getByRole("application", { name: "Image viewer" })).toBeVisible()
  })
})
