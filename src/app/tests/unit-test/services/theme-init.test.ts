/** The pre-paint script resolves language, theme, accent, density and motion from the stored preferences (no flash). */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { resetModules } from "@/test/modules"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"

const root = document.documentElement

/**
 * Stores preferences the way the Zustand persist store writes them.
 * @param ui - The `ui` slice to store.
 */
const store = (ui: object) => localStorage.setItem("rona-store", JSON.stringify({ state: { ui } }))

/** Runs the script afresh, as the browser does on every page load. */
async function load(): Promise<void> {
  resetModules()
  await import("../../../theme-init")
}

beforeEach(() => {
  localStorage.clear()
  document.head.innerHTML = `<meta name="theme-color" content="#000000"><meta name="theme-color" content="#000000">`
  root.removeAttribute("lang")
  for (const key of ["theme", "accent", "density", "reduceMotion"]) delete root.dataset[key]
  stubGlobal("navigator", { languages: ["fr-FR", "ID-id"] })
})
afterEach(() => unstubAllGlobals())

describe("theme-init", () => {
  it("is dark and ember with the browser's first supported language when nothing is stored", async () => {
    await load()
    expect(root.lang).toBe("id")
    expect(root.dataset.theme).toBe("dark")
    expect(root.dataset.accent).toBeUndefined()
    expect(root.dataset.density).toBeUndefined()
    expect(root.dataset.reduceMotion).toBeUndefined()
    expect([...document.querySelectorAll("meta")].map(m => m.getAttribute("content"))).toEqual([
      "#232323",
      "#232323"
    ])
  })

  it("falls back to English when no browser language is supported or none is reported", async () => {
    stubGlobal("navigator", { languages: ["fr-FR", "de"] })
    await load()
    expect(root.lang).toBe("en")
    stubGlobal("navigator", {})
    await load()
    expect(root.lang).toBe("en")
  })

  it("applies the stored language, light theme, accent, density and reduced motion, and tints the browser bars", async () => {
    store({ locale: "en", theme: "light", accentColor: "teal", density: "compact", reduceMotion: true })
    await load()
    expect(root.lang).toBe("en")
    expect(root.dataset).toMatchObject({
      theme: "light",
      accent: "teal",
      density: "compact",
      reduceMotion: "true"
    })
    expect([...document.querySelectorAll("meta")].map(m => m.getAttribute("content"))).toEqual([
      "#fafafa",
      "#fafafa"
    ])
  })

  it("takes the blue accent, and treats the legacy 'system' theme as dark", async () => {
    store({ locale: "xx", theme: "system", accentColor: "blue", reduceMotion: false })
    await load()
    expect(root.lang).toBe("id") // an unknown stored language falls back to the browser's
    expect(root.dataset.theme).toBe("dark")
    expect(root.dataset.accent).toBe("blue")
    expect(root.dataset.reduceMotion).toBeUndefined()
  })

  it("keeps ember for a retired accent and ignores a store without a ui section", async () => {
    store({ accentColor: "amber" })
    await load()
    expect(root.dataset.accent).toBeUndefined()
    localStorage.setItem("rona-store", JSON.stringify({}))
    await load()
    expect(root.dataset.theme).toBe("dark")
  })

  it("leaves the page alone when the stored value is not JSON", async () => {
    localStorage.setItem("rona-store", "{broken")
    await load()
    expect(root.dataset.theme).toBeUndefined()
    expect(root.getAttribute("lang")).toBeNull()
  })
})
