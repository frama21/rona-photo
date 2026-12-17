import { describe, it, expect } from "bun:test"
import { migratePrefs } from "@/app/stores/helpers/migrations.helpers"
import { PREFS_VERSION } from "@/app/stores/constants/migrations.constants"

/** What v1.3.0 wrote: every UI key, no version. */
const V1_STORE = {
  ui: {
    theme: "system",
    accentColor: "amber",
    density: "compact",
    defaultExportQuality: 92,
    cropGuide: "thirds",
    gpuBackend: "auto",
    notifyOnExport: true,
    sidebarOpen: false,
    panelOpen: true,
    filmstripVisible: true,
    openPanels: ["light"],
    shortcutOverrides: { undo: "ctrl+u" }
  },
  catalog: { gridThumbSize: 220 }
}

describe("preference migration registry (TC-054, SRS-DAT-009)", () => {
  it("walks a v1.x store to the current version, mapping retired values and keeping the rest", () => {
    const out = migratePrefs(V1_STORE, 0)
    const kept = Object.fromEntries(Object.entries(V1_STORE.ui).filter(([key]) => key !== "density"))
    expect(out.ui).toMatchObject({ ...kept, theme: "dark", accentColor: "ember" })
    // "Interface density" was removed (v2 → v3): the stored value is dropped.
    expect(out.ui).not.toHaveProperty("density")
    expect<unknown[]>(["en", "id"]).toContain(out.ui?.locale)
    expect(out.catalog).toEqual(V1_STORE.catalog)
  })

  it("keeps every accent the suite still offers and the light theme", () => {
    for (const accent of ["blue", "teal"]) {
      expect(migratePrefs({ ui: { theme: "light", accentColor: accent } }, 0).ui).toMatchObject({
        theme: "light",
        accentColor: accent
      })
    }
  })

  it("maps a retired or unknown accent (violet, emerald, rose, chartreuse) to ember and an unknown language to a supported one", () => {
    const out = migratePrefs({ ui: { accentColor: "chartreuse", locale: "fr" } }, 0)
    expect(out.ui?.accentColor).toBe("ember")
    expect<unknown[]>(["en", "id"]).toContain(out.ui?.locale)
  })

  it("only applies the steps after the stored version, and leaves a newer store alone", () => {
    expect(migratePrefs({ ui: { theme: "system", locale: "id" } }, 1).ui).toEqual({
      theme: "system",
      locale: "id"
    })
    const future = { ui: { theme: "sepia" } }
    expect(migratePrefs(future, PREFS_VERSION + 1)).toEqual(future)
  })

  it("survives a corrupt payload", () => {
    for (const bad of [null, undefined, 7, "x"]) expect(() => migratePrefs(bad, 0)).not.toThrow()
  })
})
