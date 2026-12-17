/** Service worker lifecycle: registration (production only), update and offline notices, update checks, connectivity toasts. */
import { afterEach, beforeEach, describe, expect, it, mock, vi } from "bun:test"
import { stubGetter, stubGlobal, unstubAllGlobals } from "@/test/globals"
import { waitUntil } from "@/test/wait"
import { useAppStore } from "@/app/stores"
import { dismissToast, getSnapshot } from "@/shared/components/ui/services/toast.service"
import { UPDATE_CHECK_MS, UPDATING_KEY, VISIBLE_CHECK_MIN_MS } from "@/app/constants"
import { APP_VERSION } from "@/app/config"

type Options = {
  immediate: boolean
  onNeedRefresh: () => void
  onOfflineReady: () => void
  onRegisteredSW: (url: string, registration: ServiceWorkerRegistration | undefined) => void
}
let options: Options
const updateSW = vi.fn<(reload: boolean) => Promise<void>>(async () => undefined)
const registerSW = vi.fn((given: Options) => {
  options = given
  return updateSW
})
mock.module("virtual:pwa-register", () => ({ registerSW }))

import { startPwa } from "../../../services/pwa.service"

/** Listeners the service added, so the next test starts without them. */
const added: Array<[EventTarget, string, EventListener]> = []
const spies: Array<{ mockRestore: () => void }> = []
/** Update controllers subscribed to the shared store, so the next test's update does not wake them. */
const unsubscribers: Array<() => void> = []
const reload = vi.fn<() => void>()
let getRegistration: () => Promise<{ waiting?: object | null } | undefined>
let online: boolean

beforeEach(() => {
  process.env.PROD = "true"
  process.env.DEV = ""
  online = true
  sessionStorage.clear()
  useAppStore.setState(useAppStore.getInitialState(), true)
  getRegistration = async () => undefined
  stubGlobal("navigator", {
    serviceWorker: { getRegistration: () => getRegistration() },
    get onLine() {
      return online
    }
  })
  for (const target of [window, document]) {
    const real = target.addEventListener.bind(target) as (
      type: string,
      listener: EventListener,
      opts?: boolean | AddEventListenerOptions
    ) => void
    spies.push(
      vi
        .spyOn(target, "addEventListener")
        .mockImplementation((type: string, listener: EventListener, opts?: boolean | AddEventListenerOptions) => {
          added.push([target, type, listener])
          real(type, listener, opts)
        })
    )
  }
  const subscribe = useAppStore.subscribe.bind(useAppStore)
  spies.push(
    vi.spyOn(useAppStore, "subscribe").mockImplementation(listener => {
      const unsubscribe = subscribe(listener)
      unsubscribers.push(unsubscribe)
      return unsubscribe
    })
  )
  spies.push(vi.spyOn(window.location, "reload").mockImplementation(reload))
})

afterEach(() => {
  process.env.PROD = ""
  process.env.DEV = "true"
  for (const spy of spies.splice(0)) spy.mockRestore()
  for (const unsubscribe of unsubscribers.splice(0)) unsubscribe()
  for (const [target, type, listener] of added.splice(0)) target.removeEventListener(type, listener)
  for (const item of getSnapshot()) dismissToast(item.id)
  unstubAllGlobals()
  vi.restoreAllMocks()
  registerSW.mockClear()
  updateSW.mockClear()
  reload.mockClear()
})

/** Starts the service and waits until it registered the worker. */
async function start(): Promise<Options> {
  startPwa(useAppStore)
  await waitUntil(() => expect(registerSW).toHaveBeenCalledTimes(1))
  return options
}

/**
 * A service worker registration that records update checks.
 * @param installing - What is installing, if anything.
 * @returns The registration and its update spy.
 */
function registration(installing: object | null = null) {
  const update = vi.fn<() => Promise<void>>(async () => undefined)
  return { update, registration: { update, installing } as unknown as ServiceWorkerRegistration }
}

const toasts = () => getSnapshot().map(item => item.title)
const project = (projectId: string | null) => useAppStore.setState(s => ({ catalog: { ...s.catalog, projectId } }))

describe("startPwa availability", () => {
  it("does nothing outside a production build", async () => {
    process.env.PROD = ""
    startPwa(useAppStore)
    window.dispatchEvent(new Event("offline"))
    await new Promise(resolve => setImmediate(resolve))
    expect(registerSW).not.toHaveBeenCalled()
    expect(toasts()).toEqual([])
  })

  it("does nothing in a browser without service workers", async () => {
    stubGlobal("navigator", {})
    startPwa(useAppStore)
    await new Promise(resolve => setImmediate(resolve))
    expect(registerSW).not.toHaveBeenCalled()
  })

  it("registers the worker at once and keeps running when registering fails", async () => {
    const opts = await start()
    expect(opts.immediate).toBe(true)
    registerSW.mockImplementationOnce(() => {
      throw new Error("registration refused")
    })
    expect(() => startPwa(useAppStore)).not.toThrow()
    await waitUntil(() => expect(registerSW).toHaveBeenCalledTimes(2))
    window.dispatchEvent(new Event("offline"))
    expect(toasts()).toContain("You're offline") // the connectivity notices do not depend on the worker
  })
})

describe("notices", () => {
  it("confirms a finished update once, after the reload", async () => {
    sessionStorage.setItem(UPDATING_KEY, "1")
    await start()
    expect(toasts()).toEqual([`RONA updated to v${APP_VERSION}`])
    expect(sessionStorage.getItem(UPDATING_KEY)).toBeNull()
    expect(getSnapshot()[0]).toMatchObject({ type: "success", duration: 6000 })
  })

  it("shows no 'updated' notice on an ordinary start", async () => {
    await start()
    expect(toasts()).toEqual([])
  })

  it("survives blocked storage", async () => {
    stubGlobal("sessionStorage", {
      getItem: () => {
        throw new Error("blocked")
      },
      setItem: () => {
        throw new Error("blocked")
      },
      removeItem: () => {
        throw new Error("blocked")
      }
    })
    const opts = await start()
    expect(toasts()).toEqual([])
    opts.onNeedRefresh() // no project open: applies at once, and only the "updated" marker cannot be saved
    await waitUntil(() => expect(reload).toHaveBeenCalledTimes(1))
  })

  it("tells the user when the device goes offline and when it is back", async () => {
    await start()
    window.dispatchEvent(new Event("offline"))
    expect(getSnapshot()[0]).toMatchObject({ type: "warning", title: "You're offline", duration: 6000 })
    expect(getSnapshot()[0].description).toContain("Editing keeps working")
    window.dispatchEvent(new Event("online"))
    expect(getSnapshot()[1]).toMatchObject({ type: "success", title: "Back online" })
  })

  it("announces that the app is ready to work offline", async () => {
    const opts = await start()
    opts.onOfflineReady()
    expect(getSnapshot()[0]).toMatchObject({ type: "success", title: "Ready to work offline" })
  })
})

describe("update checks", () => {
  it("asks for a new build every hour", async () => {
    const setInterval = vi.spyOn(window, "setInterval")
    const opts = await start()
    const { registration: reg, update } = registration()
    opts.onRegisteredSW("/sw.js", reg)
    expect(setInterval).toHaveBeenCalledWith(expect.any(Function), UPDATE_CHECK_MS)
    const check = setInterval.mock.calls[0][0] as () => void
    check()
    expect(update).toHaveBeenCalledTimes(1)
  })

  it("schedules nothing when the registration is missing", async () => {
    const setInterval = vi.spyOn(window, "setInterval")
    const opts = await start()
    opts.onRegisteredSW("/sw.js", undefined)
    expect(setInterval).not.toHaveBeenCalled()
  })

  it("checks when the connection returns, but not while offline or while a worker is installing", async () => {
    const opts = await start()
    const idle = registration()
    const busy = registration({})
    opts.onRegisteredSW("/sw.js", idle.registration)
    opts.onRegisteredSW("/sw.js", busy.registration)
    window.dispatchEvent(new Event("online"))
    expect(idle.update).toHaveBeenCalledTimes(1)
    expect(busy.update).not.toHaveBeenCalled()
    online = false
    window.dispatchEvent(new Event("online"))
    expect(idle.update).toHaveBeenCalledTimes(1)
  })

  it("ignores a failed check; the next one retries", async () => {
    const opts = await start()
    const { registration: reg, update } = registration()
    update.mockRejectedValueOnce(new Error("server down"))
    opts.onRegisteredSW("/sw.js", reg)
    window.dispatchEvent(new Event("online"))
    window.dispatchEvent(new Event("online"))
    await new Promise(resolve => setImmediate(resolve))
    expect(update).toHaveBeenCalledTimes(2)
  })

  it("checks when the tab becomes visible again, at most every few minutes", async () => {
    const t0 = 1_000_000
    const now = vi.spyOn(Date, "now").mockReturnValue(t0)
    const opts = await start()
    const { registration: reg, update } = registration()
    opts.onRegisteredSW("/sw.js", reg)
    let state = "visible"
    stubGetter(document, "visibilityState", () => state)

    document.dispatchEvent(new Event("visibilitychange")) // just checked at registration time
    expect(update).not.toHaveBeenCalled()

    now.mockReturnValue(t0 + VISIBLE_CHECK_MIN_MS + 1)
    state = "hidden"
    document.dispatchEvent(new Event("visibilitychange"))
    expect(update).not.toHaveBeenCalled()

    state = "visible"
    document.dispatchEvent(new Event("visibilitychange"))
    expect(update).toHaveBeenCalledTimes(1)
    document.dispatchEvent(new Event("visibilitychange")) // the check just reset the clock
    expect(update).toHaveBeenCalledTimes(1)
  })
})

describe("a new build is waiting", () => {
  it("with a project open, tells the user once and applies only when they ask", async () => {
    project("p1")
    const waiting = { state: "installed", addEventListener: vi.fn<(type: string, fn: () => void) => void>() }
    getRegistration = async () => ({ waiting })
    const opts = await start()

    opts.onNeedRefresh()
    expect(getSnapshot()[0]).toMatchObject({
      type: "info",
      title: "A new version of RONA is available",
      duration: 0,
      action: { label: "Update now" }
    })
    expect(useAppStore.getState().ui.updateReady).toBe(true)
    expect(updateSW).not.toHaveBeenCalled()

    dismissToast(getSnapshot()[0].id)
    opts.onNeedRefresh() // workbox reports the same waiting worker again after a later check
    expect(getSnapshot()).toHaveLength(0)

    useAppStore.getState().ui.requestUpdateApply()
    await waitUntil(() => expect(updateSW).toHaveBeenCalledWith(true))
    expect(sessionStorage.getItem(UPDATING_KEY)).toBe("1")

    const [type, onChange] = waiting.addEventListener.mock.calls[0]
    expect(type).toBe("statechange")
    onChange()
    expect(reload).not.toHaveBeenCalled() // still "installed"
    waiting.state = "activated"
    onChange()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it("lets the toast button ask for the update", async () => {
    project("p1")
    const opts = await start()
    opts.onNeedRefresh()
    getSnapshot()[0].action!.onClick()
    expect(useAppStore.getState().ui.updateApplyRequested).toBe(true)
    await waitUntil(() => expect(reload).toHaveBeenCalledTimes(1)) // no waiting worker left: already activated elsewhere
  })

  it("with no project open, applies at once without a notice and reloads when no worker is waiting", async () => {
    const opts = await start()
    opts.onNeedRefresh()
    await waitUntil(() => expect(reload).toHaveBeenCalledTimes(1))
    expect(toasts()).toEqual([])
    expect(updateSW).not.toHaveBeenCalled()
    expect(sessionStorage.getItem(UPDATING_KEY)).toBe("1")
  })

  it("reloads when the registration is gone as well", async () => {
    getRegistration = async () => ({ waiting: null })
    const opts = await start()
    opts.onNeedRefresh()
    await waitUntil(() => expect(reload).toHaveBeenCalledTimes(1))
  })
})
