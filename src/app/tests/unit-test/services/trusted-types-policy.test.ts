import { afterEach, describe, expect, it } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { allowScriptURL, installTrustedTypesPolicy } from "../../../services"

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
  it("rejects a URL that cannot be parsed", () => {
    expect(allowScriptURL("http://[", origin)).toBe(false)
    expect(allowScriptURL("blob:not a url", origin)).toBe(false)
  })
})

describe("installTrustedTypesPolicy", () => {
  const origin = "https://rona.example"
  afterEach(() => unstubAllGlobals())
  type Rules = {
    createScriptURL: (input: string) => string | null
    createHTML: (input: string, type: string, sink?: string) => string | null
    createScript: (input: string, type: string, sink?: string) => string | null
  }
  /** A browser with Trusted Types; the policies it was given are kept by name. */
  function browser(existing = false) {
    const policies = new Map<string, Rules>()
    stubGlobal("trustedTypes", {
      createPolicy: (name: string, rules: Rules) => {
        if (existing) throw new TypeError("Policy with name default already exists")
        policies.set(name, rules)
      }
    })
    return policies
  }

  it("does nothing where the browser has no Trusted Types", () => {
    stubGlobal("trustedTypes", undefined)
    expect(() => installTrustedTypesPolicy()).not.toThrow()
  })

  it("registers a default policy: own-origin script URLs, DOMParser HTML, eval and Function only", () => {
    stubGlobal("location", { origin })
    const policies = browser()
    installTrustedTypesPolicy()
    const policy = policies.get("default")!
    expect(policy.createScriptURL("/assets/worker.js")).toBe("/assets/worker.js")
    expect(policy.createScriptURL("https://evil.example/x.js")).toBeNull()
    expect(policy.createHTML("<b>x</b>", "TrustedHTML", "DOMParser parseFromString")).toBe("<b>x</b>")
    expect(policy.createHTML("<b>x</b>", "TrustedHTML", "Element innerHTML")).toBeNull()
    expect(policy.createHTML("<b>x</b>", "TrustedHTML")).toBe("<b>x</b>") // a browser that names no sink
    expect(policy.createScript("1", "TrustedScript", "eval")).toBe("1")
    expect(policy.createScript("1", "TrustedScript", "HTMLScriptElement text")).toBeNull()
  })

  it("keeps the first default policy when one already exists", () => {
    browser(true)
    expect(() => installTrustedTypesPolicy()).not.toThrow()
  })
})
