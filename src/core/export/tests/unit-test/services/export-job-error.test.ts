import { describe, expect, it } from "bun:test"
import { asJobError, ExportJobError } from "../../../services/export-job-error.service"
import { TileRenderError } from "../../../services/tiled-render.service"

describe("asJobError", () => {
  it.each([
    [new DOMException("x", "AbortError"), "cancelled"],
    [new DOMException("x", "QuotaExceededError"), "storage"],
    [Object.assign(new Error("x"), { name: "ExportStorageError" }), "storage"],
    [new TileRenderError({ x: 0, y: 0, width: 1, height: 1 }), "render"],
    [new Error("x"), "decode"],
    [undefined, "decode"]
  ])("maps %s to %s and keeps the cause", (err, code) => {
    const out = asJobError(err, "decode")
    expect(out).toBeInstanceOf(ExportJobError)
    expect<string>(out.code).toBe(code)
    expect(out.message).toBe(`export-${code}`)
    expect(out.cause).toBe(err)
  })

  it("passes a typed error through", () => {
    const err = new ExportJobError("memory")
    expect(asJobError(err, "render")).toBe(err)
  })
})
