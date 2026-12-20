/** core/project's import rules without the codecs: order, batches, duplicates, leaving, sidecars and erasing. */
import { describe, it, expect, vi, beforeEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { applySidecarFiles } from "../../../services/sidecar-read.service"
import { createImportQueue } from "../../../services/import-queue.service"
import { importInOrder } from "../../../services/import-run.service"
import { eraseImage } from "../../../services/erase-image.service"
import { createDefaultEditSettings } from "@/core/entities/edit-settings"
import { DELETE_REFUSED, IMPORT_LEFT } from "../../../constants/import.constants"
import type { ImportRun } from "../../../types/import.types"
import { FakeDir } from "../../../../../test/fake-dir"
import { makeImageRecord } from "../../../../../test/factories"

const deleteAssetsFor = vi.fn(async (..._a: unknown[]) => undefined)
const deleteOriginal = vi.fn(async (..._a: unknown[]) => undefined)
await mockModule("@/core/storage/services/storage.service", () => ({
  initStorage: async () => undefined,
  storage: {
    deleteAssetsFor: (...a: unknown[]) => deleteAssetsFor(...a),
    deleteOriginal: (...a: unknown[]) => deleteOriginal(...a)
  }
}))

const files = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ file: new File(["x"], `${i}.jpg`), relativePath: `${i}.jpg` }))
/** A run that records what it adds; `hashes` gives each file's hash. */
function run(patch: Partial<ImportRun> = {}, hashes: string[] = []) {
  const added: string[][] = []
  const job: ImportRun = {
    projectId: "p1",
    signal: new AbortController().signal,
    knownHashes: new Set(),
    concurrency: 2,
    process: async s => {
      if (s.file.name === "bad.jpg") throw new Error("boom")
      const i = Number.parseInt(s.file.name, 10)
      return { ...makeImageRecord(String(i)), phash: hashes[i] ?? "" }
    },
    add: records => added.push(records.map(r => r.id)) > 0,
    onProgress: () => undefined,
    ...patch
  }
  return { job, added }
}

beforeEach(() => deleteAssetsFor.mockClear())

describe("importInOrder", () => {
  it("adds in file order, in growing batches, and counts failures", async () => {
    const { job, added } = run()
    const list = [...files(8), { file: new File(["x"], "bad.jpg"), relativePath: "bad.jpg" }]
    const { summary, left } = await importInOrder(list, job)
    expect(added).toEqual([["0"], ["1", "2"], ["3", "4", "5", "6"], ["7"]])
    expect([summary.imported, summary.errors, summary.cancelled, left]).toEqual([
      8,
      [{ file: "bad.jpg", message: "boom" }],
      false,
      false
    ])
  })

  it("skips a near duplicate and deletes the files written for it", async () => {
    const { job, added } = run({ skipDuplicates: true }, ["ffffffffffffffff", "ffffffffffffffff"])
    const { summary } = await importInOrder(files(2), job)
    expect([added, summary.skippedDuplicates]).toEqual([[["0"]], 1])
    expect(deleteAssetsFor).toHaveBeenCalledWith("p1", "1")
  })

  it("adds nothing more once its project is left, and drops the files written", async () => {
    const stop = new AbortController()
    const { job, added } = run({ signal: stop.signal, concurrency: 1, onProgress: () => stop.abort(IMPORT_LEFT) })
    const { summary, left } = await importInOrder(files(3), job)
    await new Promise(r => setTimeout(r, 0))
    expect([added, summary.imported, summary.cancelled, left]).toEqual([[], 0, true, true])
    expect(deleteAssetsFor).toHaveBeenCalledWith("p1", "0")
  })

  it("keeps what was processed when the user cancels", async () => {
    const stop = new AbortController()
    const { job, added } = run({ signal: stop.signal, concurrency: 1, onProgress: () => stop.abort() })
    const { summary, left } = await importInOrder(files(3), job)
    expect([added, summary.imported, summary.cancelled, left]).toEqual([[["0"]], 1, true, false])
  })
})

describe("createImportQueue", () => {
  it("runs one import at a time and stops all of them when their project is left", async () => {
    const queue = createImportQueue()
    const order: string[] = []
    const first = new AbortController()
    let release!: () => void
    const a = queue.run("a", "p1", first, () =>
      new Promise<void>(r => (release = r)).then(() => void order.push("a"))
    )
    const b = queue.run("b", "p1", new AbortController(), async () => void order.push("b"))
    expect([queue.busy(), queue.has("p1"), queue.has(null)]).toEqual([true, true, false])
    queue.stop()
    expect(first.signal.reason).toBe(IMPORT_LEFT)
    await Promise.resolve()
    release()
    await Promise.all([a, b])
    expect([order, queue.busy()]).toEqual([["a", "b"], false])
  })
})

describe("sidecars and erasing", () => {
  const rules = { maxRonaBytes: 1000, maxXmpBytes: 1000, isShallow: () => true, newId: () => "n" }

  it("applies a RONA sidecar, and ignores one over the limit", async () => {
    const json = JSON.stringify({ app: "RONA", rating: 9, flag: "pick", keywords: ["k", 1] })
    const record = makeImageRecord("a")
    await applySidecarFiles(record, { rona: new File([json], "a.rona.json") }, { ...rules, maxRonaBytes: 3 })
    expect(record.rating).toBe(0)
    await applySidecarFiles(record, { rona: new File([json], "a.rona.json") }, rules)
    expect([record.rating, record.flag, record.keywords, record.processed]).toEqual([5, "pick", ["k"], true])
  })

  it("fails with a code when the original cannot be erased, and leaves its assets", async () => {
    const dir = new FakeDir("shoot")
    const handle = dir as unknown as FileSystemDirectoryHandle
    const image = { ...makeImageRecord("a"), relativePath: "a.jpg" }
    const refused = vi.spyOn(dir, "removeEntry").mockRejectedValueOnce(new DOMException("a", "NotAllowedError"))
    await expect(eraseImage("p1", image, handle, undefined, ".rona.json")).rejects.toThrow(DELETE_REFUSED)
    expect(deleteAssetsFor).not.toHaveBeenCalled()
    refused.mockRestore()
    dir.put("a.jpg", "x")
    dir.put("a.xmp", "x")
    await eraseImage("p1", image, handle, undefined, ".rona.json")
    expect([await dir.text("a.jpg"), await dir.text("a.xmp")]).toEqual([null, null])
    expect(deleteAssetsFor).toHaveBeenCalledTimes(1)
  })
})

describe("what a record brings along", () => {
  const rules = { maxRonaBytes: 1000, maxXmpBytes: 2000, isShallow: () => true, newId: () => "n" }

  it("counts unsupported photos, and the RAW ones among them, without calling them imported", async () => {
    const { job } = run({
      process: async s => ({
        ...makeImageRecord(s.file.name),
        unsupported: true,
        isRaw: s.file.name === "0.jpg"
      })
    })
    const { summary } = await importInOrder(files(2), job)
    expect([summary.imported, summary.unsupported, summary.rawCataloged, summary.importedIds]).toEqual([
      0,
      2,
      1,
      []
    ])
  })

  it("takes the colour label and metadata of a RONA sidecar", async () => {
    const record = makeImageRecord("a")
    const json = JSON.stringify({ app: "RONA", colorLabel: "blue", metadata: { title: "T" } })
    await applySidecarFiles(record, { rona: new File([json], "a.rona.json") }, rules)
    expect([record.colorLabel, record.metadata]).toEqual(["blue", { title: "T" }])
  })

  it("keeps a hex label of a RONA sidecar and drops one that is not canonical", async () => {
    for (const [stored, want] of [
      ["#14b8a6", "#14b8a6"],
      ["#14B8A6", "none"],
      ["teal", "none"]
    ]) {
      const record = makeImageRecord("a")
      const json = JSON.stringify({ app: "RONA", colorLabel: stored })
      await applySidecarFiles(record, { rona: new File([json], "a.rona.json") }, rules)
      expect(record.colorLabel).toBe(want as never)
    }
  })

  it("reads only the five standard names from xmp:Label; any other text stays none", async () => {
    const xmp = (
      label: string
    ) => `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
      <rdf:Description xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmp:Rating="3" xmp:Label="${label}"/></rdf:RDF></x:xmpmeta>`
    for (const [label, want] of [
      ["Blue", "blue"],
      ["#14b8a6", "none"],
      ["Approved", "none"]
    ]) {
      const record = makeImageRecord("a")
      await applySidecarFiles(record, { xmp: new File([xmp(label)], "a.xmp") }, rules)
      expect([record.rating, record.colorLabel]).toEqual([3, want as never])
    }
  })

  it("reads an XMP white balance of a RAW as the shift from its own as-shot white", async () => {
    const record = {
      ...makeImageRecord("a"),
      isRaw: true,
      processVersion: 2 as const,
      asShot: { kelvin: 6000, tint: 10 }
    }
    const xmp = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
      <rdf:Description xmlns:crs="http://ns.adobe.com/camera-raw-settings/1.0/" crs:WhiteBalance="Custom"
      crs:Temperature="6000" crs:Tint="+10"/></rdf:RDF></x:xmpmeta>`
    await applySidecarFiles(record, { xmp: new File([xmp], "a.xmp") }, rules)
    const neutral = createDefaultEditSettings()
    expect([record.editSettings.temp, record.editSettings.tint]).toEqual([neutral.temp, neutral.tint])
    expect(record.history).toHaveLength(1)
  })

  it("leaves the record alone when an XMP sidecar cannot be read", async () => {
    const record = makeImageRecord("a")
    const unreadable = Object.assign(new File(["x"], "a.xmp"), {
      text: () => Promise.reject(new Error("read failed"))
    })
    await applySidecarFiles(record, { xmp: unreadable }, rules)
    expect([record.processed, record.history]).toEqual([makeImageRecord("a").processed, []])
  })

  it("erases the browser's copy of an original, and both places of an enhanced DNG", async () => {
    deleteOriginal.mockClear()
    const image = { ...makeImageRecord("a"), relativePath: "day/a.cr3" }
    await eraseImage(
      "p1",
      { ...image, enhanced: { type: "denoise", sourceId: "a", at: "t" } },
      null,
      "sig",
      ".rona.json"
    )
    expect(deleteOriginal.mock.calls).toEqual([
      ["p1", "day/a.cr3"],
      ["p1", "a.dng"],
      ["p1", "a-2.dng"]
    ])
    expect(deleteAssetsFor).toHaveBeenCalledWith("p1", "a", ["a.sig.jpg"])
  })
})
