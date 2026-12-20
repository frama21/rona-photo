import { describe, it, expect } from "bun:test"
import { createDefaultEditSettings } from "../../edit-settings/helpers/defaults.helpers"
import type { ImageRecord } from "../../image-record/types"
import { editSettingsToXmpString } from "../../xmp/helpers/write.helpers"
import { parseXmpString } from "../../xmp/helpers/read.helpers"
import { parseLrtemplate } from "../../xmp/helpers/lrtemplate.helpers"

function makeImage(overrides: Partial<ImageRecord> = {}): ImageRecord {
  return {
    id: "00000000-0000-4000-8000-000000000000",
    fileName: "photo.jpg",
    relativePath: "photos/photo.jpg",
    fileSize: 1024,
    mimeType: "image/jpeg",
    dimensions: { width: 4000, height: 3000 },
    captureDate: "2026-01-01T00:00:00.000Z",
    importDate: "2026-01-02T00:00:00.000Z",
    exif: {},
    rating: 0,
    colorLabel: "none",
    flag: "none",
    keywords: [],
    metadata: {},
    editSettings: createDefaultEditSettings(),
    masks: [],
    snapshots: [],
    history: [],
    historyIndex: -1,
    phash: "0000000000000000",
    isRaw: false,
    unsupported: false,
    missing: false,
    processed: true,
    ...overrides
  }
}

describe("editSettingsToXmpString / parseXmpString round-trip", () => {
  it("round-trips tweaked settings, rating, and label", () => {
    const settings = createDefaultEditSettings()
    settings.exposure = 0.5
    settings.contrast = 18
    settings.hsl.red.sat = -25
    settings.vignette.amount = -40
    settings.crop.enabled = true
    settings.crop.angle = 2.5
    settings.crop.rect = { x: 0.1, y: 0.05, width: 0.8, height: 0.9 }

    const image = makeImage({ editSettings: settings, rating: 4, colorLabel: "blue" })
    const xmp = editSettingsToXmpString(image)

    expect(xmp).toContain("<?xpacket begin=")
    expect(xmp).toContain('xmlns:crs="http://ns.adobe.com/camera-raw-settings/1.0/"')

    const parsed = parseXmpString(xmp)
    expect(parsed.rating).toBe(4)
    expect(parsed.label).toBe("Blue")

    const p = parsed.settings
    expect(p.exposure).toBeCloseTo(0.5, 2)
    expect(p.contrast).toBeCloseTo(18, 5)
    expect(p.hsl?.red.sat).toBeCloseTo(-25, 5)
    // untouched HSL ranges stay at defaults so partial application is safe
    expect(p.hsl?.green.hue).toBeCloseTo(0, 5)
    expect(p.vignette?.amount).toBeCloseTo(-40, 5)
    expect(p.vignette?.midpoint).toBeCloseTo(50, 5) // default filled in
    expect(p.crop?.enabled).toBe(true)
    expect(p.crop?.angle).toBeCloseTo(2.5, 5)
    expect(p.crop?.rect.x).toBeCloseTo(0.1, 5)
    expect(p.crop?.rect.y).toBeCloseTo(0.05, 5)
    expect(p.crop?.rect.width).toBeCloseTo(0.8, 5)
    expect(p.crop?.rect.height).toBeCloseTo(0.9, 5)
    expect(p.temp).toBeCloseTo(5500, 5)
    expect(p.monochrome).toBe(false)
  })

  it("writes xmp:Label only for the five standard names; a hex label writes none", () => {
    expect(editSettingsToXmpString(makeImage({ colorLabel: "purple" }))).toContain('xmp:Label="Purple"')
    for (const colorLabel of ["#14b8a6", "none"] as const) {
      const xmp = editSettingsToXmpString(makeImage({ colorLabel, rating: 2 }))
      expect(xmp).not.toContain("xmp:Label")
      expect(xmp).toContain('xmp:Rating="2"')
      expect(parseXmpString(xmp).label).toBeUndefined()
    }
  })

  it("parses element-form crs values and tolerates missing keys", () => {
    const xmp = `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
 <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about=""
    xmlns:crs="http://ns.adobe.com/camera-raw-settings/1.0/"
    xmlns:xmp="http://ns.adobe.com/xap/1.0/">
   <crs:Exposure2012>+0.75</crs:Exposure2012>
   <crs:Shadows2012>30</crs:Shadows2012>
   <crs:GrainAmount>20</crs:GrainAmount>
   <xmp:Rating>3</xmp:Rating>
  </rdf:Description>
 </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`

    const parsed = parseXmpString(xmp)
    expect(parsed.rating).toBe(3)
    expect(parsed.label).toBeUndefined()
    expect(parsed.settings.exposure).toBeCloseTo(0.75, 5)
    expect(parsed.settings.shadows).toBeCloseTo(30, 5)
    // grain group present with defaults filled in for missing subkeys
    expect(parsed.settings.grain?.amount).toBeCloseTo(20, 5)
    expect(parsed.settings.grain?.size).toBeCloseTo(25, 5)
    // groups with no keys present are omitted entirely
    expect(parsed.settings.vignette).toBeUndefined()
    expect(parsed.settings.crop).toBeUndefined()
    expect(parsed.settings.contrast).toBeUndefined()
  })
})

describe("parseLrtemplate", () => {
  it("extracts the title and mapped settings from a Lua preset table", () => {
    const lrtemplate = `s = {
	id = "8AA168E1-1B84-4C86-B7C3-3EF5B4E7E6AF",
	internalName = "Punchy",
	title = ZSTR "$$$/UserPresets/Punchy=Punchy",
	type = "Develop",
	value = {
		settings = {
			Exposure2012 = 0.33,
			Contrast2012 = 15,
			SaturationAdjustmentRed = -20,
			PostCropVignetteAmount = -35,
			ConvertToGrayscale = false,
			SplitToningShadowHue = 220,
		},
	},
	version = 0,
}`

    const { name, settings } = parseLrtemplate(lrtemplate)
    expect(name).toBe("Punchy")
    expect(settings.exposure).toBeCloseTo(0.33, 5)
    expect(settings.contrast).toBeCloseTo(15, 5)
    expect(settings.hsl?.red.sat).toBeCloseTo(-20, 5)
    expect(settings.vignette?.amount).toBeCloseTo(-35, 5)
    expect(settings.monochrome).toBe(false)
    expect(settings.colorGrading?.shadows.hue).toBeCloseTo(220, 5)
    // keys absent from the template are absent from the partial
    expect(settings.temp).toBeUndefined()
    expect(settings.grain).toBeUndefined()
  })

  it("imports no settings from a settings block that is never closed", () => {
    const { name, settings } = parseLrtemplate(
      'title = ZSTR "Cut" settings = { Exposure2012 = 1, Contrast2012 = 5,'
    )
    expect(name).toBe("Cut")
    expect(settings).toEqual(parseLrtemplate("").settings)
    expect(settings.exposure).toBeUndefined()
  })
})

describe("unmapped crs key preservation (§4.5)", () => {
  it("captures crs keys RONA doesn't model and re-emits them once, non-lossily", () => {
    // A camera-raw sidecar carries keys RONA has no field for, incl. an escaped value.
    const source = [
      '<x:xmpmeta xmlns:x="adobe:ns:meta/">',
      ' <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
      '  <rdf:Description rdf:about=""',
      '    xmlns:crs="http://ns.adobe.com/camera-raw-settings/1.0/"',
      '    crs:Exposure2012="0.25"',
      '    crs:ProcessVersion="11.0"',
      '    crs:ToneCurveName2012="Custom &amp; Bold"',
      '    crs:PointColors="a,b,c"',
      "  />",
      " </rdf:RDF>",
      "</x:xmpmeta>"
    ].join("\n")

    const parsed = parseXmpString(source)
    // Mapped key applied; unknown keys captured + XML-decoded.
    expect(parsed.settings.exposure).toBeCloseTo(0.25, 5)
    expect(parsed.unmapped).toBeDefined()
    expect(parsed.unmapped?.ProcessVersion).toBe("11.0")
    expect(parsed.unmapped?.ToneCurveName2012).toBe("Custom & Bold")
    expect(parsed.unmapped?.PointColors).toBe("a,b,c")
    // A key RONA DOES map must not leak into unmapped.
    expect(parsed.unmapped?.Exposure2012).toBeUndefined()

    // Round-trip: the unmapped keys ride ImageRecord.xmpExtra back into the XMP.
    const image = makeImage({ xmpExtra: parsed.unmapped })
    const out = editSettingsToXmpString(image)
    expect(out).toContain('crs:ProcessVersion="11.0"')
    // The escaped value is single-escaped on re-emit (no &amp;amp;).
    expect(out).toContain('crs:ToneCurveName2012="Custom &amp; Bold"')
    expect(out).not.toContain("&amp;amp;")
    // Re-parsing yields identical unmapped keys (stable round-trip).
    expect(parseXmpString(out).unmapped).toEqual(parsed.unmapped)
    // RONA's own keys are never duplicated by the passthrough.
    expect(out.match(/crs:Exposure2012=/g)?.length).toBe(1)
  })
})

describe("structured (Seq/Bag) crs preservation (§5h review fix)", () => {
  it("captures and re-emits an element-form (pre-2012) ToneCurve verbatim as a child element", () => {
    const source = [
      '<x:xmpmeta xmlns:x="adobe:ns:meta/">',
      ' <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
      '  <rdf:Description rdf:about=""',
      '    xmlns:crs="http://ns.adobe.com/camera-raw-settings/1.0/"',
      '    crs:Exposure2012="0.1">',
      "   <crs:ToneCurve>",
      "    <rdf:Seq>",
      "     <rdf:li>0, 0</rdf:li>",
      "     <rdf:li>255, 255</rdf:li>",
      "    </rdf:Seq>",
      "   </crs:ToneCurve>",
      "  </rdf:Description>",
      " </rdf:RDF>",
      "</x:xmpmeta>"
    ].join("\n")

    const parsed = parseXmpString(source)
    expect(parsed.settings.exposure).toBeCloseTo(0.1, 5)
    // The structured value is captured verbatim (contains its child tags).
    expect(parsed.unmapped?.ToneCurve).toBeDefined()
    expect(parsed.unmapped!.ToneCurve).toContain("<rdf:Seq>")
    expect(parsed.unmapped!.ToneCurve).toContain("255, 255")

    // Re-emit: it comes back as a child element (not an escaped attribute) and
    // re-parsing yields the identical structured value (stable round-trip).
    const out = editSettingsToXmpString(makeImage({ xmpExtra: parsed.unmapped }))
    expect(out).toContain("<crs:ToneCurve>")
    expect(out).toContain("<rdf:Seq>")
    expect(out).not.toContain("&lt;rdf:Seq&gt;") // NOT escaped into an attribute
    expect(parseXmpString(out).unmapped?.ToneCurve).toBe(parsed.unmapped!.ToneCurve)
  })
})

describe("tone curve (ADR-0052)", () => {
  it("reads the XMP PV2012 curves and parametric keys, and writes them back", () => {
    const source = [
      '<x:xmpmeta xmlns:x="adobe:ns:meta/">',
      ' <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
      '  <rdf:Description rdf:about=""',
      '    xmlns:crs="http://ns.adobe.com/camera-raw-settings/1.0/"',
      '    crs:ParametricLights="-20" crs:ParametricShadowSplit="30">',
      "   <crs:ToneCurvePV2012Red>",
      "    <rdf:Seq>",
      "     <rdf:li>0, 0</rdf:li>",
      "     <rdf:li>128, 153</rdf:li>",
      "     <rdf:li>255, 255</rdf:li>",
      "    </rdf:Seq>",
      "   </crs:ToneCurvePV2012Red>",
      "  </rdf:Description>",
      " </rdf:RDF>",
      "</x:xmpmeta>"
    ].join("\n")
    const parsed = parseXmpString(source)
    expect(parsed.unmapped?.ToneCurvePV2012Red).toBeUndefined()
    const curve = parsed.settings.toneCurve!
    expect(curve.red).toHaveLength(3)
    expect(curve.red[1][1]).toBeCloseTo(153 / 255, 5)
    expect(curve.lights).toBe(-20)
    expect(curve.shadowSplit).toBe(30)

    const settings = { ...makeImage().editSettings, toneCurve: curve }
    const out = editSettingsToXmpString(makeImage({ editSettings: settings }))
    expect(out).toContain("<rdf:li>128, 153</rdf:li>")
    expect(out).toContain('crs:ParametricLights="-20"')
    expect(parseXmpString(out).settings.toneCurve?.red).toEqual(curve.red)
  })
})

describe("Color Grading Global (the fourth wheel)", () => {
  it("writes crs:ColorGradeGlobal* and reads them back", () => {
    const settings = createDefaultEditSettings()
    settings.colorGrading.global = { hue: 210, sat: 35, lum: -12 }
    const xmp = editSettingsToXmpString(makeImage({ editSettings: settings }))
    expect(xmp).toMatch(/ColorGradeGlobalHue="?210/)
    expect(parseXmpString(xmp).settings.colorGrading?.global).toEqual({ hue: 210, sat: 35, lum: -12 })
  })
})
