import { describe, it, expect, beforeEach } from "bun:test"
import { useAppStore } from "@/app/stores"
import { IMPORTABLE_EXTENSIONS } from "@/core/codecs/decode/constants"
import { clearErrorLog, recordError } from "@/shared/services"
import { buildDiagnostics, formatDiagnostics, sanitiseForDiagnostics } from "../../../helpers"

beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState(), true)
  clearErrorLog()
})

describe("sanitiseForDiagnostics (SRS-FTR-040: no file names, paths, photos or metadata)", () => {
  it("redacts paths, known photo/sidecar extensions and quoted free text", () => {
    expect(sanitiseForDiagnostics("Could not read /Users/jane/Photos/beach.jpg")).toBe("Could not read [path]")
    expect(sanitiseForDiagnostics('Model download failed for "sunset.CR2"')).toBe(
      "Model download failed for [value]"
    )
    expect(sanitiseForDiagnostics("Sidecar side.xmp is malformed")).toBe("Sidecar [file] is malformed")
    expect(sanitiseForDiagnostics("Keyword 'Bali Trip 2026' rejected")).toBe("Keyword [value] rejected")
  })

  it("redacts the file name of every format the app imports", () => {
    for (const ext of IMPORTABLE_EXTENSIONS)
      expect(sanitiseForDiagnostics(`Cannot read IMG_1.${ext.toUpperCase()} here`)).toBe("Cannot read [file] here")
  })

  it("leaves ordinary error text alone", () => {
    expect(sanitiseForDiagnostics("Model download failed (HTTP 503)")).toBe("Model download failed (HTTP 503)")
  })
})

describe("buildDiagnostics / formatDiagnostics (TC-134)", () => {
  it("includes only the allowed fields: version, commit, browser, GPU, isolation, storage, locale, prefs, errors", async () => {
    useAppStore.getState().ui.setGpuBackend("webgl2")
    useAppStore.getState().ui.setSingleKeyShortcuts(false)
    recordError("Could not open /Users/jane/Photos/IMG_0001.CR3")

    const bundle = await buildDiagnostics()
    expect(bundle.appVersion).toBeTruthy()
    expect(bundle.gpuBackendPreference).toBe("webgl2")
    expect(typeof bundle.webgpuSupported).toBe("boolean")
    expect(typeof bundle.crossOriginIsolated).toBe("boolean")
    expect(bundle.locale).toMatch(/^(en|id)$/)
    expect(bundle.nonDefaultPreferences).toEqual(expect.arrayContaining(["gpuBackend", "singleKeyShortcuts"]))
    expect(bundle.recentErrors).toEqual(["Could not open [path]"])

    const text = formatDiagnostics(bundle)
    expect(text).toContain(bundle.appVersion)
    expect(text).toContain("gpuBackend")
    expect(text).toContain("Could not open [path]")
    // never a raw file name/path, even inside the rendered text
    expect(text).not.toMatch(/IMG_0001/)
  })

  it("says which GPU the numbers come from, and marks a software rasteriser", async () => {
    const bundle = await buildDiagnostics()
    expect(typeof bundle.gpuRenderer).toBe("string")
    expect(typeof bundle.softwareGL).toBe("boolean")
    const text = formatDiagnostics({ ...bundle, gpuRenderer: "ANGLE (Google, SwiftShader)", softwareGL: true })
    expect(text).toContain(
      "GPU: ANGLE (Google, SwiftShader) (software rendering: timings are not hardware numbers)"
    )
    expect(formatDiagnostics({ ...bundle, gpuRenderer: "Adreno (TM) 610", softwareGL: false })).not.toContain(
      "software rendering"
    )
    expect(text).toContain("CPU cores:")
  })

  it("lists no non-default preferences and no errors when there are none", async () => {
    const bundle = await buildDiagnostics()
    expect(bundle.nonDefaultPreferences).toEqual([])
    expect(bundle.recentErrors).toEqual([])
    expect(formatDiagnostics(bundle)).toContain("Non-default preferences: none")
    expect(formatDiagnostics(bundle)).not.toContain("Recent errors:")
  })

  it("lists the export traces and the import timings of the session when there are some", async () => {
    const bundle = await buildDiagnostics()
    const text = formatDiagnostics({
      ...bundle,
      exportTraces: ["  - job 1a2b3c4d #0 jpeg 24.0 MP: ok"],
      importTimings: ["scan 120 ms", "thumbs 800 ms"]
    })
    expect(text).toContain("Export traces:\n  - job 1a2b3c4d #0 jpeg 24.0 MP: ok")
    expect(text).toContain("Import timings (this session):\n  scan 120 ms\n  thumbs 800 ms")
    const quiet = formatDiagnostics({ ...bundle, exportTraces: [], importTimings: [] })
    expect(quiet).not.toContain("Export traces:")
    expect(quiet).not.toContain("Import timings")
  })
})
