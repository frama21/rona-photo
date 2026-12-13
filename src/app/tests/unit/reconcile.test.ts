/** Reconciling a project database with its folder (SRS-DAT, ADR-0027): records are never dropped. */
import { describe, it, expect } from "vitest"
import type { ImageRecord } from "@/shared/entities/image-record"
import type { ScannedFile } from "@/core/storage/types/filesystem-api.types"
import { reconcileWithFolder } from "@/shared/services/catalog/helpers/reconcile.helpers"

const rec = (path: string, over: Partial<ImageRecord> = {}) =>
  ({
    id: path,
    fileName: path.split("/").pop(),
    relativePath: path,
    fileSize: 100,
    processed: false,
    missing: false,
    ...over
  }) as unknown as ImageRecord

const file = (path: string, size = 100): ScannedFile => ({
  relativePath: path,
  file: { name: path.split("/").pop(), size } as unknown as File
})

describe("reconcileWithFolder", () => {
  it("keeps records found by relative path untouched and imports only unknown files", () => {
    const images = [rec("a/1.jpg", { processed: true }), rec("a/2.jpg")]
    const r = reconcileWithFolder(images, [file("a/1.jpg"), file("a/2.jpg"), file("a/3.jpg")])
    expect(r.toImport.map(f => f.relativePath)).toEqual(["a/3.jpg"])
    expect([r.restored, r.edited, r.missing, r.relinked]).toEqual([2, 1, 0, 0])
    expect(images.every(i => !i.missing)).toBe(true)
  })

  it("flags a record whose file is gone as missing and keeps it", () => {
    const images = [rec("a/1.jpg", { processed: true })]
    const r = reconcileWithFolder(images, [])
    expect(images).toHaveLength(1)
    expect(images[0].missing).toBe(true)
    expect(r.missing).toBe(1)
  })

  it("re-links a moved file with the same name and size instead of duplicating it", () => {
    const images = [rec("old/1.jpg", { processed: true })]
    const r = reconcileWithFolder(images, [file("new/1.jpg")])
    expect(images[0].relativePath).toBe("new/1.jpg")
    expect(images[0].missing).toBe(false)
    expect([r.relinked, r.restored, r.toImport.length]).toEqual([1, 1, 0])
  })

  it("does not guess when the name/size match is ambiguous", () => {
    const images = [rec("x/1.jpg"), rec("y/1.jpg")]
    const r = reconcileWithFolder(images, [file("z/1.jpg")])
    expect(r.missing).toBe(2)
    expect(r.toImport).toHaveLength(1)
  })

  it("never flags an enhanced .DNG (it lives in browser storage) as missing", () => {
    const images = [rec("e.dng", { enhanced: {} as never })]
    expect(reconcileWithFolder(images, []).missing).toBe(0)
    expect(images[0].missing).toBe(false)
  })
})
