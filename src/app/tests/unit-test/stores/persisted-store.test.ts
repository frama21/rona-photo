/**
 * Persisted preferences stay byte-compatible (restructure B6 oracle, SRS-DAT-009): a stored `rona-store` blob from
 * v1.3.0 (unversioned) and from v2 rehydrates to the same state, and what is written back is the same string. The
 * snapshots were recorded before the store moved to app/stores; they must never change in a structural refactor.
 */
import { describe, it, expect, beforeEach } from "bun:test"
import { resetModules } from "@/test/modules"

const KEY = "rona-store"

/** What v1.3.0 wrote: every UI key, no version. */
const V1_BLOB = {
  state: {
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
    catalog: { gridThumbSize: "large" }
  }
}

/** What the current release writes (version 4). */
const V2_BLOB = {
  state: {
    ui: {
      theme: "light",
      accentColor: "teal",
      locale: "id",
      defaultExportQuality: 80,
      cropGuide: "golden",
      gpuBackend: "webgl2",
      notifyOnExport: false,
      sidebarOpen: true,
      panelOpen: false,
      filmstripVisible: false,
      openPanels: ["light", "color"],
      shortcutOverrides: { redo: "ctrl+shift+y" },
      singleKeyShortcuts: false,
      reduceMotion: true
    },
    catalog: { gridThumbSize: "small" }
  },
  version: 4
}

/**
 * Loads a fresh store module over `blob`, then forces a write so the persisted string can be compared.
 * @param blob - The stored value, or null for a first visit.
 * @returns The rehydrated preferences and what was written back.
 */
async function roundTrip(blob: unknown) {
  localStorage.clear()
  if (blob) localStorage.setItem(KEY, JSON.stringify(blob))
  resetModules()
  const { useAppStore } = await import("@/app/stores")
  await useAppStore.persist.rehydrate()
  const s = useAppStore.getState()
  // Any preference write re-persists the whole partialized state; writing the same value changes nothing else.
  s.ui.setCropGuide(s.ui.cropGuide)
  const {
    theme,
    accentColor,
    locale,
    gpuBackend,
    openPanels,
    shortcutOverrides,
    singleKeyShortcuts,
    reduceMotion
  } = s.ui
  return {
    state: {
      theme,
      accentColor,
      locale,
      gpuBackend,
      openPanels,
      shortcutOverrides,
      singleKeyShortcuts,
      reduceMotion
    },
    gridThumbSize: s.catalog.gridThumbSize,
    written: localStorage.getItem(KEY)
  }
}

describe("persisted rona-store compatibility", () => {
  beforeEach(() => localStorage.clear())

  it("v1.3.0 blob (unversioned)", async () => {
    expect(await roundTrip(V1_BLOB)).toMatchSnapshot()
  })

  it("v2 blob (version 4)", async () => {
    expect(await roundTrip(V2_BLOB)).toMatchSnapshot()
  })

  it("first visit (nothing stored)", async () => {
    expect(await roundTrip(null)).toMatchSnapshot()
  })
})
