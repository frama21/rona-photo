/** Settings dialog (UID §14.4): every section renders and the preferences it owns take effect. */
import { test, expect } from "@playwright/test"

test("settings sections render and preferences apply", async ({ page }) => {
  await page.goto("/")
  await page.getByRole("button", { name: "Settings" }).first().click()
  const dialog = page.getByRole("dialog", { name: "Settings" })
  const section = (name: string) =>
    dialog.getByRole("navigation", { name: "Settings sections" }).getByRole("button", { name })

  // Settings opens on About (first in the list), with the app details; General and Shortcuts no longer exist
  await expect(section("About")).toHaveAttribute("aria-current", "true")
  await expect(dialog.getByText("Version", { exact: true })).toBeVisible()
  await expect(section("General")).toHaveCount(0)
  await expect(section("Shortcuts")).toHaveCount(0)

  // Appearance: language lives here now, then theme + accent reach the document ("Interface density" was removed in v2)
  await section("Appearance").click()
  await expect(dialog.getByRole("combobox", { name: "Language" })).toBeVisible()
  await dialog.getByRole("button", { name: "Light theme" }).click()
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light")
  await dialog.getByRole("button", { name: "Dark theme" }).click()
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark")
  await dialog.getByRole("radio", { name: "Teal" }).click()
  await expect(page.locator("html")).toHaveAttribute("data-accent", "teal")

  // Performance: dev block exists only in dev builds; GPU backend choice is offered
  await section("Performance").click()
  await expect(dialog.getByText("Developer")).toBeVisible()
  await expect(dialog.getByText(/GPU/i).first()).toBeVisible()

  // Storage, About
  await section("Storage").click()
  await expect(dialog.getByText(/Storage backend|Database format|Recent/i).first()).toBeVisible()

  // Changelog: a virtualised timeline, newest first; older releases mount only when scrolled to
  await section("Changelog").click()
  const notes = dialog.getByRole("region", { name: "Release notes" })
  const newest = notes.getByRole("heading", { level: 3 }).first()
  await expect(newest).toBeVisible()
  const newestName = (await newest.textContent())!
  const mounted = await notes.locator("article").count()
  const total = await notes.evaluate(el => el.firstElementChild!.getBoundingClientRect().height)
  expect(mounted).toBeLessThan(8)
  expect(total).toBeGreaterThan(2000)
  await notes.evaluate(el => el.scrollTo({ top: el.scrollHeight }))
  await expect(notes.getByRole("heading", { level: 3, name: newestName, exact: true })).toHaveCount(0)
  await expect(dialog.getByRole("button", { name: "Back to top" })).toBeVisible()

  await section("About").click()
  await expect(dialog.getByText("RONA").first()).toBeVisible()

  // Deep link state survives a reload: theme choice persisted
  await page.keyboard.press("Escape")
  await page.reload()
  await expect(page.locator("html")).toHaveAttribute("data-accent", "teal")
})
