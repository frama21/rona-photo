import { afterEach, describe, expect, it, vi } from "bun:test"
import { stubGetter, stubGlobal, unstubAllGlobals } from "@/test/globals"
import { notifyIfHidden, requestNotifyPermission } from "@/shared/helpers"

type Permission = "default" | "granted" | "denied"

/** A fake Notification constructor that records what was shown. */
function fakeNotification(permission: Permission, request: () => Promise<Permission> = async () => permission) {
  const shown: Array<[string, NotificationOptions | undefined]> = []
  class Fake {
    static permission = permission
    static requestPermission = vi.fn(request)
    constructor(title: string, options?: NotificationOptions) {
      shown.push([title, options])
    }
  }
  stubGlobal("Notification", Fake)
  // `"Notification" in window` reads the window object, which is not globalThis in the fake DOM.
  stubGlobal("window", Object.assign(Object.create(globalThis.window), { Notification: Fake }))
  return { Fake, shown }
}

afterEach(() => unstubAllGlobals())

describe("requestNotifyPermission", () => {
  it("is false without the Notification API", async () => {
    stubGlobal("window", {})
    expect(await requestNotifyPermission()).toBe(false)
  })

  it("answers from the stored decision without asking again", async () => {
    const granted = fakeNotification("granted")
    expect(await requestNotifyPermission()).toBe(true)
    expect(granted.Fake.requestPermission).not.toHaveBeenCalled()
    const denied = fakeNotification("denied")
    expect(await requestNotifyPermission()).toBe(false)
    expect(denied.Fake.requestPermission).not.toHaveBeenCalled()
  })

  it("asks while undecided and reports the answer", async () => {
    fakeNotification("default", async () => "granted")
    expect(await requestNotifyPermission()).toBe(true)
    fakeNotification("default", async () => "denied")
    expect(await requestNotifyPermission()).toBe(false)
  })

  it("is false when the prompt itself fails", async () => {
    fakeNotification("default", async () => {
      throw new Error("blocked")
    })
    expect(await requestNotifyPermission()).toBe(false)
  })
})

describe("notifyIfHidden", () => {
  it("shows nothing without the API, without permission, or while the tab is visible", () => {
    stubGlobal("window", {})
    expect(() => notifyIfHidden("t", "b")).not.toThrow()

    const denied = fakeNotification("denied")
    stubGetter(document, "hidden", () => true)
    notifyIfHidden("t", "b")
    expect(denied.shown).toEqual([])

    const granted = fakeNotification("granted")
    stubGetter(document, "hidden", () => false)
    notifyIfHidden("t", "b")
    expect(granted.shown).toEqual([])
  })

  it("shows the notification when the tab is hidden and permission is granted", () => {
    const { shown } = fakeNotification("granted")
    stubGetter(document, "hidden", () => true)
    notifyIfHidden("Export done", "3 photos")
    expect(shown).toEqual([["Export done", { body: "3 photos", icon: "/icon-192.png", tag: "rona-export" }]])
  })

  it("never throws when the browser refuses to construct it", () => {
    class Broken {
      static permission = "granted"
      constructor() {
        throw new TypeError("Illegal constructor")
      }
    }
    stubGlobal("Notification", Broken)
    stubGlobal("window", Object.assign(Object.create(globalThis.window), { Notification: Broken }))
    stubGetter(document, "hidden", () => true)
    expect(() => notifyIfHidden("t", "b")).not.toThrow()
  })
})
