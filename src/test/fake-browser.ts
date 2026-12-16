/**
 * One browser profile with real RONA tabs in it: shared OPFS, IndexedDB and Web Locks, and a separate module graph per
 * tab. A test file using it must mock `idb-keyval` with `./fake-idb`.
 */
import { vi } from "vitest"
import { FakeDir } from "./fake-dir"
import { wipeIdb } from "./fake-idb"

/** Exclusive Web Locks, enough for `request` and `query`. */
export class FakeLocks {
  private held = new Map<string, Promise<unknown>>()
  async request<T>(name: string, job: () => Promise<T>): Promise<T> {
    const before = this.held.get(name)
    const run = (before ?? Promise.resolve()).catch(() => undefined).then(job)
    const done = run.catch(() => undefined)
    this.held.set(name, done)
    void done.then(() => this.held.get(name) === done && this.held.delete(name))
    return run
  }
  async query() {
    return { held: [...this.held.keys()].map(name => ({ name })) }
  }
  /** Every tab died: the browser lets go of their locks. */
  reset() {
    this.held.clear()
  }
}

export interface Browser {
  opfs: FakeDir
  locks: FakeLocks
}

/** The tabs opened in the current profile. */
let tabs: { persistence: { whenSaved: () => Promise<void> } }[] = []
const realTimeout = globalThis.setTimeout

/** Lets everything that does not wait for a timer finish: promise chains, and Blob reads, which run in real time. */
export async function settle(): Promise<void> {
  await vi.advanceTimersByTimeAsync(20)
  await new Promise(r => realTimeout(r, 15))
  await vi.advanceTimersByTimeAsync(0)
}

/** Runs out the save debounce, then waits until every tab's writes have ended. */
export async function saved(): Promise<void> {
  await vi.advanceTimersByTimeAsync(5000)
  for (const tab of tabs) await tab.persistence.whenSaved()
  await settle()
}

/** A fresh profile; `navigator` points at it. */
export function newBrowser(): Browser {
  wipeIdb()
  tabs = []
  const browser = { opfs: new FakeDir(), locks: new FakeLocks() }
  vi.stubGlobal("navigator", {
    storage: { getDirectory: async () => browser.opfs, estimate: async () => ({}) },
    locks: browser.locks,
    userAgent: "test",
    hardwareConcurrency: 4,
    language: "en",
    languages: ["en"]
  })
  return browser
}

/** Opens a tab: its own copy of the app's modules, wired as `init.service` does. */
export async function openTab() {
  vi.resetModules()
  const { useAppStore } = await import("@/app/stores")
  const persistence = await import("@/app/stores/persistence")
  const catalog = await import("@/shared/services/catalog/services")
  persistence.registerDirHandleResolver(catalog.getProjectDirHandle)
  persistence.registerDbWatch({
    stamp: catalog.stampProjectDb,
    changed: catalog.projectDbChanged,
    keepCopy: catalog.keepLosingVersion,
    backupFailed: catalog.warnBackupFailed
  })
  persistence.registerCatalogSync(catalog.syncCatalog)
  const stop = persistence.startPersistence(useAppStore)
  const tab = {
    useAppStore,
    persistence,
    catalog,
    stop,
    cat: () => useAppStore.getState().catalog,
    status: () => useAppStore.getState().status
  }
  tabs.push(tab)
  return tab
}
export type Tab = Awaited<ReturnType<typeof openTab>>

/** The tab (and every other) is killed: no timer fires any more and its locks are released. */
export function killTabs(browser: Browser, ...dead: Tab[]): void {
  vi.clearAllTimers()
  dead.forEach(t => t.stop())
  browser.locks.reset()
}
