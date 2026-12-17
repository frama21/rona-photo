/** A moved file with several candidates waits as a question until the user answers it or decides later. */
import { beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "@/test/store-test-utils"
import type { Ambiguity } from "@/shared/services/catalog/types"

const resolveAmbiguity = vi.fn<(folder: unknown, id: string, path: string | null) => Promise<string>>()
const readCatalog = vi.fn<(folder: unknown) => Promise<{ catalog: unknown }>>()
await mockModule("@/shared/services/catalog/services/catalog-reconcile.service", async original => ({
  ...original,
  resolveAmbiguity
}))
await mockModule("@/shared/services/catalog/services/catalog-file.service", async original => ({
  ...original,
  readCatalog
}))

import {
  answerAmbiguity,
  decideLater,
  getAmbiguities,
  setAmbiguities,
  subscribeAmbiguities
} from "@/shared/services/catalog/services/catalog-ambiguity.service"
import { useAppStore } from "@/app/stores"

const folder = { name: "project" } as unknown as FileSystemDirectoryHandle
const question = (id: string): Ambiguity => ({ id, path: `old/${id}.jpg`, candidates: [] })

beforeEach(() => {
  resolveAmbiguity.mockReset().mockResolvedValue("written")
  readCatalog.mockReset().mockResolvedValue({
    catalog: {
      files: {
        q1: { rating: 4, colorLabel: "red", flag: "pick", keywords: ["sea"] },
        q2: { rating: 2, keywords: [] }
      }
    }
  })
  resetStore(["a"])
  useAppStore.getState().catalog.updateImage("a", { relativePath: "new/a.jpg" })
  setAmbiguities(folder, [])
})

describe("the queue", () => {
  it("holds the questions of the folder that was just opened and tells subscribers", () => {
    const heard = vi.fn()
    const stop = subscribeAmbiguities(heard)
    const list = [question("q1"), question("q2")]
    setAmbiguities(folder, list)
    expect(getAmbiguities()).toBe(list)
    expect(heard).toHaveBeenCalledTimes(1)
    stop()
    setAmbiguities(folder, [])
    expect(heard).toHaveBeenCalledTimes(1)
  })

  it("drops every question on 'Decide later'", () => {
    setAmbiguities(folder, [question("q1"), question("q2")])
    const heard = vi.fn()
    const stop = subscribeAmbiguities(heard)
    decideLater()
    expect(getAmbiguities()).toEqual([])
    expect(heard).toHaveBeenCalledTimes(1)
    stop()
  })
})

describe("answerAmbiguity", () => {
  it("removes the answered question first, and writes the chosen path into the catalog", async () => {
    setAmbiguities(folder, [question("q1"), question("q2")])
    await answerAmbiguity("q1", "new/a.jpg")
    expect(getAmbiguities().map(a => a.id)).toEqual(["q2"])
    expect(resolveAmbiguity).toHaveBeenCalledWith(folder, "q1", "new/a.jpg")
  })

  it("gives the photo now at that path the data of the catalog entry", async () => {
    setAmbiguities(folder, [question("q1")])
    await answerAmbiguity("q1", "new/a.jpg")
    expect(useAppStore.getState().catalog.images[0]).toMatchObject({
      rating: 4,
      colorLabel: "red",
      flag: "pick",
      keywords: ["sea"]
    })
  })

  it("defaults the label and the flag an entry does not have", async () => {
    useAppStore.getState().catalog.updateImage("a", { colorLabel: "blue", flag: "reject" })
    setAmbiguities(folder, [question("q2")])
    await answerAmbiguity("q2", "new/a.jpg")
    expect(useAppStore.getState().catalog.images[0]).toMatchObject({ rating: 2, colorLabel: "none", flag: "none" })
  })

  it("does not touch any photo when 'none of these' was chosen or the write was refused", async () => {
    setAmbiguities(folder, [question("q1")])
    await answerAmbiguity("q1", null)
    expect(resolveAmbiguity).toHaveBeenCalledWith(folder, "q1", null)
    expect(readCatalog).not.toHaveBeenCalled()

    resolveAmbiguity.mockResolvedValue("readonly")
    setAmbiguities(folder, [question("q1")])
    await answerAmbiguity("q1", "new/a.jpg")
    expect(readCatalog).not.toHaveBeenCalled()
    expect(useAppStore.getState().catalog.images[0]!.rating).toBe(0)
  })

  it("leaves the photos alone when no photo sits at the path or the entry is gone", async () => {
    setAmbiguities(folder, [question("q1")])
    await answerAmbiguity("q1", "elsewhere/x.jpg")
    expect(useAppStore.getState().catalog.images[0]!.rating).toBe(0)

    readCatalog.mockResolvedValue({ catalog: null })
    setAmbiguities(folder, [question("q1")])
    await answerAmbiguity("q1", "new/a.jpg")
    expect(useAppStore.getState().catalog.images[0]!.rating).toBe(0)
  })
})
