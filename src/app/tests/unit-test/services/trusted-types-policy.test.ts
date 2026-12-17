import { describe, expect, it } from "bun:test"
import { allowScriptURL } from "../../../services"

describe("Trusted Types default policy: script URLs", () => {
  const origin = "https://rona.example"
  it("allows the app's own workers, service worker and self-made blob URLs", () => {
    expect(allowScriptURL("/sw.js", origin)).toBe(true)
    expect(allowScriptURL("https://rona.example/assets/worker-abc.js", origin)).toBe(true)
    expect(allowScriptURL("blob:https://rona.example/5f3c", origin)).toBe(true)
  })
  it("rejects other origins, other origins' blobs and data/javascript URLs", () => {
    expect(allowScriptURL("https://evil.example/x.js", origin)).toBe(false)
    expect(allowScriptURL("blob:https://evil.example/5f3c", origin)).toBe(false)
    expect(allowScriptURL("data:text/javascript,alert(1)", origin)).toBe(false)
    expect(allowScriptURL("javascript:alert(1)", origin)).toBe(false)
  })
})
