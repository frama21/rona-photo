/** Saving, reopening and several tabs on one project: no finished edit is ever lost (plan 2, 3, 4, Z1, Z2, Z6). */
import { afterEach, beforeEach, describe, expect, it, vi, setSystemTime } from "bun:test"
import { advanceTimers } from "@/test/wait"
import { mockModule } from "@/test/mock-module"
import { unstubAllGlobals } from "@/test/globals"
import { makeImageRecord } from "../../../test/factories"
import { killTabs, newBrowser, openTab, saved, settle, type Browser, type Tab } from "../../../test/fake-browser"
import { FakeDir } from "../../../test/fake-dir"

await mockModule("idb-keyval", () => import("../../../test/fake-idb"))

let browser: Browser
const rating = (t: Tab, id = "a") => t.cat().images.find(i => i.id === id)?.rating

/** A browser-storage project with a few photos (a and b), saved. */
async function newProject(tab: Tab, ids = ["a", "b"]): Promise<string> {
  const id = await tab.catalog.createOpfsProject("Trip")
  tab.useAppStore.setState(s => void s.catalog.images.push(...ids.map(i => makeImageRecord(i))))
  await saved()
  return id
}
/** One Develop edit as the editor leaves it in the record: settings plus a history step. */
function edit(tab: Tab, exposure: number, id = "a") {
  tab.useAppStore.setState(s => {
    const img = s.catalog.images.find(i => i.id === id)!
    img.editSettings.exposure = exposure
    img.processed = true
    img.editedAt = new Date().toISOString()
    img.history.push({
      id: `h${exposure}`,
      label: "Exposure",
      at: img.editedAt,
      settings: JSON.parse(JSON.stringify(img.editSettings)),
      masks: []
    })
    img.historyIndex = img.history.length - 1
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  setSystemTime(new Date("2026-12-15T10:00:00Z"))
  browser = newBrowser()
})
afterEach(() => {
  vi.useRealTimers()
  unstubAllGlobals()
})

// Each "tab" loads the app afresh: under coverage on bun that passes the default 5 s. (bun's describe takes no options, so each test carries the timeout.)
const SLOW = 20_000
describe("Z1: a tab that dies before the save", () => {
  it(
    "keeps the finished edit, the rating and the collection made just before",
    async () => {
      const tab = await openTab()
      const id = await newProject(tab)
      edit(tab, 0.5)
      edit(tab, 0.8)
      tab.cat().setRating(["b"], 4)
      tab.cat().createCollection("Best")
      await settle() // far less than the 1 s debounce
      killTabs(browser, tab)

      const again = await openTab()
      expect(await again.catalog.openProject(id)).toBe(true)
      const a = again.cat().images.find(i => i.id === "a")!
      expect(a.editSettings.exposure).toBe(0.8)
      expect(a.history.map(h => h.id)).toEqual(["h0.5", "h0.8"])
      expect(a.historyIndex).toBe(1)
      expect(rating(again, "b")).toBe(4)
      expect(again.cat().collections.map(c => c.name)).toEqual(["Best"])

      // What came back is saved, so it is not needed a second time.
      await saved()
      again.cat().setRating(["b"], 1)
      await saved()
      killTabs(browser, again)
      const third = await openTab()
      await third.catalog.openProject(id)
      expect(rating(third, "b")).toBe(1)
    },
    SLOW
  )

  it(
    "a photo removed just before stays removed",
    async () => {
      const tab = await openTab()
      const id = await newProject(tab)
      tab.cat().removeImages(["b"])
      await settle()
      killTabs(browser, tab)
      const again = await openTab()
      await again.catalog.openProject(id)
      expect(again.cat().images.map(i => i.id)).toEqual(["a"])
    },
    SLOW
  )

  it(
    "a slider that is still being dragged is not recorded tick by tick",
    async () => {
      const tab = await openTab()
      await newProject(tab)
      const { journalSize } = await import("@/core/storage/services")
      const before = await journalSize()
      for (let i = 0; i < 50; i++)
        tab.useAppStore.setState(s => {
          s.catalog.images[0].editSettings.exposure = i / 100
        })
      await settle()
      expect(await journalSize()).toBe(before)
      edit(tab, 0.5)
      await settle()
      expect(await journalSize()).toBe(before + 1)
    },
    SLOW
  )

  it(
    "an edit that lost to a newer version of the same photo is kept in a file, not applied over it",
    async () => {
      const tab = await openTab()
      const id = await newProject(tab)
      edit(tab, 0.3)
      await settle()
      killTabs(browser, tab)
      // Another device saved the project afterwards, with its own edit of the photo.
      setSystemTime(new Date("2026-12-15T11:00:00Z"))
      const dir = browser.opfs.dirs.get(id)!
      const disk = JSON.parse((await dir.text("project-db.json"))!) as {
        updatedAt: string
        images: { editedAt?: string; editSettings: { exposure: number } }[]
      }
      disk.updatedAt = disk.images[0].editedAt = new Date().toISOString()
      disk.images[0].editSettings.exposure = -1
      dir.put("project-db.json", JSON.stringify(disk))

      const again = await openTab()
      await again.catalog.openProject(id)
      expect(again.cat().images[0].editSettings.exposure).toBe(-1)
      const kept = [...dir.files.keys()].find(f => f.includes("conflict"))
      expect(kept).toBeDefined()
      expect(await dir.text(kept!)).toContain("h0.3")
    },
    SLOW
  )
})

describe("2: 'saved' means every change so far is on disk", () => {
  it("stays 'saving' when an edit arrived while the write was running", async () => {
    const tab = await openTab()
    const id = await newProject(tab)
    let release!: () => void
    browser.opfs.hooks.beforeClose = name =>
      name === "project-db.json" ? new Promise<void>(r => (release = r)) : undefined
    tab.cat().setRating(["a"], 2)
    await advanceTimers(1000) // the write is now held
    tab.cat().setRating(["a"], 5)
    browser.opfs.hooks.beforeClose = undefined
    release()
    await settle()
    expect(tab.status().dbSaveStatus).toBe("saving")
    expect(tab.persistence.hasUnsavedChanges()).toBe(true)
    await saved()
    expect(tab.status().dbSaveStatus).toBe("saved")
    expect(tab.persistence.hasUnsavedChanges()).toBe(false)
    expect(await browser.opfs.dirs.get(id)!.text("project-db.json")).toContain('"rating":5')
  })
})

describe("3: opening projects", () => {
  it("the project asked for last stays open, whichever loads last", async () => {
    const tab = await openTab()
    const slow = await newProject(tab)
    const fast = await newProject(tab)
    tab.cat().closeProject()
    await saved()
    const read = tab.catalog.openProject
    // The first project's file is slow to read.
    const { storage } = await import("@/core/storage/services")
    const original = storage.readProjectDB.bind(storage)
    let release!: () => void
    vi.spyOn(storage, "readProjectDB").mockImplementation((async (id: string, h: never) => {
      const db = await original(id, h)
      if (id === slow) await new Promise<void>(r => (release = r))
      return db
    }) as never)
    const first = read(slow)
    await settle()
    expect(await read(fast)).toBe(true)
    release()
    await first
    expect(tab.cat().projectId).toBe(fast)
  })

  it("a project reopened while its last save still runs opens with that save's data", async () => {
    const tab = await openTab()
    const id = await newProject(tab)
    let release!: () => void
    browser.opfs.hooks.beforeClose = name =>
      name === "project-db.json" ? new Promise<void>(r => (release = r)) : undefined
    tab.cat().setRating(["a"], 5)
    tab.cat().closeProject() // writes at once
    await settle()
    const opened = tab.catalog.openProject(id)
    await settle()
    browser.opfs.hooks.beforeClose = undefined
    release()
    await settle()
    expect(await opened).toBe(true)
    expect(rating(tab)).toBe(5)
  })

  it("the marks changed just before switching projects reach the first project's catalog", async () => {
    const tab = await openTab()
    const a = await newProject(tab)
    browser.opfs.dirs.get(a)!.put("a.jpg", "photo a")
    tab.cat().setRating(["a"], 2)
    await saved()
    expect(await browser.opfs.dirs.get(a)!.text(".creative-suite.json")).toContain('"rating": 2')
    const b = await newProject(tab, ["c", "d"]) // now b is open
    await tab.catalog.openProject(a)
    await saved()
    tab.cat().setRating(["a"], 5)
    await tab.catalog.openProject(b) // within the debounce: a is written while b is open
    await saved()
    await tab.catalog.openProject(a)
    expect(rating(tab)).toBe(5)
  })
})

describe("4: two tabs on one project", () => {
  it("the second save asks instead of overwriting the first tab's", async () => {
    const one = await openTab()
    const id = await newProject(one)
    const two = await openTab()
    await two.catalog.openProject(id)
    one.cat().setRating(["a"], 3)
    await saved()
    two.cat().setRating(["b"], 1)
    await saved()
    expect(two.status().externalDbChange).toBe(true)
    const disk = await browser.opfs.dirs.get(id)!.text("project-db.json")
    expect(JSON.parse(disk!).images.map((i: { rating: number }) => i.rating)).toEqual([3, 0])
  })

  it("Z6: Keep mine saves mine and keeps the other version in a file", async () => {
    const one = await openTab()
    const id = await newProject(one)
    const two = await openTab()
    await two.catalog.openProject(id)
    one.cat().setRating(["a"], 3)
    await saved()
    two.cat().setRating(["b"], 1)
    await saved()
    await two.catalog.keepMine()
    await saved()
    const dir = browser.opfs.dirs.get(id)!
    const ratings = async (name: string) =>
      JSON.parse((await dir.text(name))!).images.map((i: { rating: number }) => i.rating)
    expect(await ratings("project-db.json")).toEqual([0, 1])
    expect(await ratings([...dir.files.keys()].find(f => f.includes("conflict"))!)).toEqual([3, 0])
    expect(two.status().externalDbChange).toBe(false)
  })

  it("Z6: Reload takes the other version and keeps mine in a file", async () => {
    const one = await openTab()
    const id = await newProject(one)
    const two = await openTab()
    await two.catalog.openProject(id)
    one.cat().setRating(["a"], 3)
    await saved()
    two.cat().setRating(["b"], 1)
    await saved()
    await two.catalog.reloadFromDisk()
    expect([rating(two, "a"), rating(two, "b")]).toEqual([3, 0])
    const dir = browser.opfs.dirs.get(id)!
    const kept = JSON.parse((await dir.text([...dir.files.keys()].find(f => f.includes("conflict"))!))!)
    expect(kept.images.map((i: { rating: number }) => i.rating)).toEqual([0, 1])
    // The dropped version does not come back from the journal.
    killTabs(browser, one, two)
    const later = await openTab()
    await later.catalog.openProject(id)
    expect([rating(later, "a"), rating(later, "b")]).toEqual([3, 0])
  })

  it("the question belongs to its project: the next one opened saves normally", async () => {
    const one = await openTab()
    const id = await newProject(one)
    const two = await openTab()
    await two.catalog.openProject(id)
    one.cat().setRating(["a"], 3)
    await saved()
    two.cat().setRating(["b"], 1)
    await saved()
    const other = await newProject(two)
    expect(two.status().externalDbChange).toBe(false)
    two.cat().setRating(["a"], 4)
    await saved()
    expect(await browser.opfs.dirs.get(other)!.text("project-db.json")).toContain('"rating":4')
    // The version that was not saved is in the first project's folder.
    expect([...browser.opfs.dirs.get(id)!.files.keys()].some(f => f.includes("conflict"))).toBe(true)
  })

  it("an edit made while the other version is loading turns the silent reload into the question", async () => {
    const one = await openTab()
    const id = await newProject(one)
    const two = await openTab()
    await two.catalog.openProject(id)
    const { storage } = await import("@/core/storage/services")
    one.cat().setRating(["a"], 3)
    await saved()
    const original = storage.readProjectDB.bind(storage)
    let release!: () => void
    vi.spyOn(storage, "readProjectDB").mockImplementation((async (pid: string, h: never) => {
      const db = await original(pid, h)
      await new Promise<void>(r => (release = r))
      return db
    }) as never)
    const check = two.catalog.checkExternalChange()
    await settle()
    two.cat().setRating(["b"], 2)
    release()
    expect(await check).toBe("conflict")
    expect(rating(two, "b")).toBe(2)
  })

  it("edits of a tab that is still open are not replayed into another", async () => {
    const one = await openTab()
    const id = await newProject(one)
    one.cat().setRating(["a"], 3)
    await settle()
    const two = await openTab()
    await two.catalog.openProject(id)
    expect(rating(two)).toBe(0)
  })
})

describe("Z2: a project with unreadable photos", () => {
  it("opens read-only and is never written back", async () => {
    const tab = await openTab()
    const id = await tab.catalog.createOpfsProject("Big")
    tab.useAppStore.setState(s => {
      for (let i = 0; i < 1500; i++) s.catalog.images.push(makeImageRecord(`i${i}`))
    })
    await saved()
    killTabs(browser, tab)
    const dir = browser.opfs.dirs.get(id)!
    dir.files.delete("images-001.json")
    dir.files.delete("images-001.json.bak")
    const again = await openTab()
    expect(await again.catalog.openProject(id)).toBe(true)
    expect(again.cat().images).toHaveLength(1000)
    expect(again.cat().readOnly).toBe(true)
    const before = await dir.text("project-db.json")
    again.cat().setRating(["i0"], 5)
    await saved()
    expect(await dir.text("project-db.json")).toBe(before)
  })
})

describe("folder projects", () => {
  it("1: closing during the import leaves the shared catalog's collections alone", async () => {
    const folder = new FakeDir("Photos")
    folder.put("a.jpg", "a")
    const tab = await openTab()
    await tab.catalog.openProjectFromDirectory(folder.handle)
    tab.useAppStore.setState(s => void s.catalog.images.push(makeImageRecord("a")))
    const set = tab.cat().createCollection("Best")
    tab.cat().addToCollection(["a"], set)
    await saved()
    expect(await folder.text(".creative-suite.json")).toContain("Best")
    tab.cat().closeProject()
    await tab.catalog.adoptCatalogAfterImport(folder.handle) // what opening does once its import ended
    expect(await folder.text(".creative-suite.json")).toContain("Best")
  })

  it("a backup of the version that lost sits next to the database in the folder", async () => {
    const folder = new FakeDir("Photos")
    folder.put("a.jpg", "a")
    const one = await openTab()
    const opened = await one.catalog.openProjectFromDirectory(folder.handle)
    const id = opened && "projectId" in opened ? opened.projectId : ""
    one.useAppStore.setState(s => void s.catalog.images.push(makeImageRecord("a")))
    await saved()
    const two = await openTab()
    await two.catalog.openProjectFromDirectory(folder.handle)
    expect(two.cat().projectId).toBe(id)
    one.cat().setRating(["a"], 3)
    await saved()
    two.cat().setRating(["a"], 1)
    await saved()
    expect(two.status().externalDbChange).toBe(true)
    await two.catalog.keepMine()
    await saved()
    const kept = [...folder.files.keys()].filter(f => f.startsWith(".rona-db.conflict-"))
    expect(kept).toHaveLength(1)
    expect(await folder.text(kept[0])).toContain('"rating":3')
  })

  it.each(["openProjectFromDirectory", "openProject"] as const)(
    "%s: an edit that lost in a fresh tab is kept in the project folder",
    async way => {
      const folder = new FakeDir("Photos")
      folder.put("a.jpg", "a")
      // A function on the handle makes fake-idb remember the handle itself instead of a clone without methods.
      folder.hooks.beforeClose = () => undefined
      const tab = await openTab()
      const opened = await tab.catalog.openProjectFromDirectory(folder.handle)
      const id = opened && "projectId" in opened ? opened.projectId : ""
      tab.useAppStore.setState(s => void s.catalog.images.push(makeImageRecord("a")))
      await saved()
      edit(tab, 0.3)
      await settle()
      killTabs(browser, tab)
      // Another device saved the folder afterwards, with its own edit of the photo.
      setSystemTime(new Date("2026-12-15T11:00:00Z"))
      const disk = JSON.parse((await folder.text(".rona-db.json"))!) as {
        updatedAt: string
        images: { editedAt?: string; editSettings: { exposure: number } }[]
      }
      disk.updatedAt = disk.images[0].editedAt = new Date().toISOString()
      disk.images[0].editSettings.exposure = -1
      folder.put(".rona-db.json", JSON.stringify(disk))

      const again = await openTab()
      if (way === "openProject") await again.catalog.openProject(id)
      else await again.catalog.openProjectFromDirectory(folder.handle)
      expect(again.cat().images[0].editSettings.exposure).toBe(-1)
      const kept = [...folder.files.keys()].find(f => f.startsWith(".rona-db.conflict-"))
      expect(kept).toBeDefined()
      expect(await folder.text(kept!)).toContain("h0.3")
    }
  )
})
