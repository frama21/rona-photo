/** The edit journal of one project is forgotten with the project, and nobody else's. */
import "@/test/node-env"
import { describe, expect, it } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { waitUntil } from "@/test/wait"
import {
  dropJournal,
  journalEdit,
  journalMark,
  journalSize,
  settleJournal,
  takeJournal
} from "../../../services/edit-journal.service"

await mockModule("idb-keyval", () => import("../../../../../test/fake-idb"))

describe("dropJournal", () => {
  it("forgets the entries of that project only, also one whose id starts the same", async () => {
    journalEdit("p", 1)
    journalEdit("pp", 2)
    journalEdit("p", 3)
    await waitUntil(async () => expect(await journalSize()).toBe(3))
    await dropJournal("p")
    expect(await journalSize()).toBe(1)
    expect(await takeJournal("p")).toEqual([])
    expect((await takeJournal("pp")).map(e => e.change)).toEqual([2])
    await settleJournal("pp", journalMark())
    expect(await journalSize()).toBe(0)
  })
})
