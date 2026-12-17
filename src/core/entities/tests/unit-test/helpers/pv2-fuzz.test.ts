import { describe, it, expect } from "bun:test"
import { hydrateEditSettings } from "../../../edit-settings/helpers/hydrate.helpers"
import { hydrateProcessVersion } from "../../../image-record/helpers/process-version.helpers"
import type { ImageRecord } from "../../../image-record/types"
import { cameraProfileFromCrs, pv2WhiteBalanceFromCrs } from "../../../xmp/helpers/white-balance.helpers"

const junk = [NaN, Infinity, -1e9, "5500", null, undefined, {}, [], "As Shot", "RONA Color", "<x/>", 0]

describe("PV2 fields from untrusted records and sidecars (fuzz)", () => {
  it("hydrateProcessVersion keeps only sane values", () => {
    for (const pv of junk)
      for (const asShot of [...junk, { kelvin: junk[0], tint: 0 }, { kelvin: 4000, tint: junk[1] }]) {
        const out = hydrateProcessVersion({ isRaw: false, processVersion: pv, asShot } as unknown as ImageRecord)
        expect(out.processVersion === undefined || out.processVersion === 2).toBe(true)
        if (out.asShot) {
          expect(Number.isFinite(out.asShot.kelvin)).toBe(true)
          expect(Number.isFinite(out.asShot.tint)).toBe(true)
        }
      }
  })

  it("cameraProfile setting always hydrates to a known id and an amount in 0..200", () => {
    for (const id of junk)
      for (const amount of junk) {
        const p = hydrateEditSettings({ cameraProfile: { id, amount } }).cameraProfile
        expect(["rona-color", "rona-neutral", "linear"]).toContain(p.id)
        expect(p.amount).toBeGreaterThanOrEqual(0)
        expect(p.amount).toBeLessThanOrEqual(200)
      }
  })

  it("XMP profile and white-balance readers never throw and never produce NaN", () => {
    for (const v of junk) {
      expect(() => cameraProfileFromCrs(v as never)).not.toThrow()
      const wb = pv2WhiteBalanceFromCrs({ temp: v as never, tint: v as never }, v as never, {
        kelvin: 4000,
        tint: -10
      })
      for (const n of [wb.temp, wb.tint]) if (n !== undefined) expect(Number.isNaN(n)).toBe(false)
    }
  })
})
