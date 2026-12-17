/** The install offer: heard from the browser, single-use, and dropped once RONA is installed. */
import { afterEach, beforeAll, describe, expect, it, vi } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { promptInstall, useInstallStore, watchInstall } from "../../../stores/install.store"

afterEach(() => {
  unstubAllGlobals()
  useInstallStore.setState({ offer: null, installed: false })
})

/** An install offer whose `prompt` is the given function. */
const offerWith = (prompt: () => Promise<void>) => Object.assign(new Event("beforeinstallprompt"), { prompt })

describe("watching the install", () => {
  beforeAll(() => {
    stubGlobal("matchMedia", (q: string) => ({ matches: q === "(display-mode: standalone)" }))
    watchInstall()
  })

  it("starts as installed when it already runs standalone", () => {
    expect(useInstallStore.getState().installed).toBe(true)
  })

  it("keeps the browser's offer, and drops it once the app is installed", () => {
    useInstallStore.setState({ installed: false })
    const offer = offerWith(async () => undefined)
    window.dispatchEvent(offer)
    expect(useInstallStore.getState().offer).toBe(offer as never)
    window.dispatchEvent(new Event("appinstalled"))
    expect(useInstallStore.getState()).toMatchObject({ offer: null, installed: true })
  })
})

describe("promptInstall", () => {
  it("says false when the browser made no offer", async () => {
    expect(await promptInstall()).toBe(false)
  })

  it("shows the prompt once and drops the offer, even when the prompt is refused", async () => {
    const prompt = vi.fn(async () => Promise.reject(new Error("dismissed")))
    useInstallStore.setState({ offer: offerWith(prompt) as never })
    expect(await promptInstall()).toBe(true)
    expect(prompt).toHaveBeenCalledTimes(1)
    expect(useInstallStore.getState().offer).toBeNull()
    expect(await promptInstall()).toBe(false)
  })
})
