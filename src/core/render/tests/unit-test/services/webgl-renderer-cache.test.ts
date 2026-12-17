import { describe, it, expect, beforeEach } from "bun:test"
import { stubGlobal } from "@/test/globals"
import { createDefaultEditSettings } from "../../../../entities/edit-settings/helpers/defaults.helpers"
import { createMask } from "../../../../entities/masks/services/factory.service"
import { RonaRenderer } from "../../../services/webgl-renderer.service"

/** A GL stand-in: every method is a spy, creators return fresh objects, shader/program status queries pass. */
function fakeGl() {
  const calls = { draw: 0, deleteTexture: 0, createTexture: 0 }
  const target: Record<string, unknown> = {
    drawArrays: () => calls.draw++,
    deleteTexture: () => calls.deleteTexture++,
    createTexture: () => (calls.createTexture++, {}),
    getShaderParameter: () => true,
    getProgramParameter: () => true,
    getExtension: () => ({})
  }
  const gl = new Proxy(target, {
    /** Unknown names are either GL constants (numbers) or spies. */
    get: (t, k: string) => t[k] ?? (/^[A-Z0-9_]+$/.test(k) ? 1 : (t[k] = () => ({})))
  })
  return { gl: gl as unknown as WebGL2RenderingContext, calls }
}

const opts = { applyCrop: true }
const image = { width: 400, height: 200 } as unknown as ImageData

/** Renders on a fake canvas whose size the test changes. */
function setup() {
  const { gl, calls } = fakeGl()
  const canvas = { width: 100, height: 50, getContext: () => gl } as unknown as HTMLCanvasElement
  const r = new RonaRenderer(canvas)
  r.setImage(image)
  return { r, canvas, calls }
}

/** Number of draw calls one render makes. */
function draws(r: RonaRenderer, calls: { draw: number }, ...args: Parameters<RonaRenderer["render"]>): number {
  const before = calls.draw
  r.render(...args)
  return calls.draw - before
}

describe("RonaRenderer render caches", () => {
  beforeEach(() => stubGlobal("ImageData", class {}))

  it("skips the geometry pass while only colour settings change", () => {
    const { r, calls } = setup()
    const s = createDefaultEditSettings()
    const first = draws(r, calls, s, [], opts)
    expect(draws(r, calls, { ...s, exposure: 1 }, [], opts)).toBe(first - 1)
    expect(draws(r, calls, { ...s, geometry: { ...s.geometry, rotate: 2 } }, [], opts)).toBe(first)
    r.setImage(image) // a new source texture
    expect(draws(r, calls, { ...s, geometry: { ...s.geometry, rotate: 2 } }, [], opts)).toBe(first)
  })

  it("keeps two sizes and does not reallocate when switching back", () => {
    const { r, canvas, calls } = setup()
    const s = createDefaultEditSettings()
    r.render(s, [], opts)
    const afterFirst = calls.createTexture
    canvas.width = 50
    canvas.height = 25
    r.render(s, [], opts)
    const afterSecond = calls.createTexture
    expect(afterSecond).toBeGreaterThan(afterFirst)
    canvas.width = 100
    canvas.height = 50
    r.render(s, [], opts)
    expect(calls.createTexture).toBe(afterSecond)
    expect(calls.deleteTexture).toBe(0)
    canvas.width = 30 // a third size evicts the least recently used one (7 targets)
    canvas.height = 15
    r.render(s, [], opts)
    expect(calls.deleteTexture).toBe(7)
  })

  it("rebuilds a mask group's coverage only when its shape changes, not its adjustments", () => {
    const { r, calls } = setup()
    const s = createDefaultEditSettings()
    const mask = createMask("linear", [], "m1")
    const first = draws(r, calls, s, [mask], opts)
    const edited = { ...mask, adjustments: { ...mask.adjustments, exposure: 1 } }
    expect(draws(r, calls, s, [edited], opts)).toBe(first - 2) // geometry + coverage skipped
    expect(draws(r, calls, s, [{ ...mask, density: 50 }], opts)).toBe(first - 1) // geometry skipped only
  })

  it("serves the overlay from the coverage cache", () => {
    const { r, calls } = setup()
    const s = createDefaultEditSettings()
    const mask = createMask("linear", [], "m1")
    draws(r, calls, s, [mask], opts)
    const plain = draws(r, calls, s, [{ ...mask, density: 50 }], opts) // builds the coverage once
    expect(draws(r, calls, s, [{ ...mask, density: 50 }], { ...opts, maskOverlayId: "m1" })).toBe(plain - 1) // the cached coverage is reused: no coverage pass
  })
})
