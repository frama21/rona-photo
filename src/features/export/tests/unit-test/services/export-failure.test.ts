/** A photo that failed in a batch: its reason is kept for the retry, and a lapsed folder permission pauses the batch. */
import { beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { makeImageRecord } from "@/test/factories"
import type { ExportBatch } from "../../../types"

const addFailedExport = vi.fn<(name: string, reason: string, id: string) => void>()
await mockModule("@/shared/components/export-queue/services", () => ({ addFailedExport }))
const ensureHandlePermission = vi.fn<(h: unknown, mode: string, ask?: boolean) => Promise<boolean>>()
await mockModule("@/core/storage/helpers/directory-files.helpers", () => ({ ensureHandlePermission }))

import { recordPhotoFailure } from "../../../services/export-failure.service"
import { ExportPhotoError } from "../../../services/export-photo-error.service"
import { clearErrorLog, recentErrors } from "@/shared/services"

const dir = {} as FileSystemDirectoryHandle
const image = makeImageRecord("a")
const batch = (over: Partial<ExportBatch> = {}, directory?: FileSystemDirectoryHandle) =>
  ({
    result: { failed: [] },
    destination: { kind: directory ? "folder" : "downloads", directory },
    share: false,
    ...over
  }) as unknown as ExportBatch

beforeEach(() => {
  addFailedExport.mockReset()
  ensureHandlePermission.mockReset()
  clearErrorLog()
})

describe("recordPhotoFailure", () => {
  it("keeps the translated reason, its code and the sequence for a retry, and logs an unexpected error", async () => {
    const b = batch()
    expect(await recordPhotoFailure(b, image, new Error("disk exploded"), 4)).toBe(false)
    expect(b.result.failed).toEqual([
      {
        fileName: "a.jpg",
        reason: expect.any(String),
        code: "write",
        imageId: "a",
        sequence: 4
      }
    ])
    expect(recentErrors()).toContain("disk exploded")
  })

  it("does not log a failure the pipeline already named", async () => {
    const b = batch()
    await recordPhotoFailure(b, image, new ExportPhotoError("memory"), 1)
    expect(b.result.failed[0].code).toBe("memory")
    expect(recentErrors()).toEqual([])
  })

  it("adds the photo to the share queue's failures only when the batch shares", async () => {
    await recordPhotoFailure(batch(), image, new Error("x"), 1)
    expect(addFailedExport).not.toHaveBeenCalled()
    await recordPhotoFailure(batch({ share: true }), image, new Error("x"), 1)
    expect(addFailedExport).toHaveBeenCalledWith("a.jpg", expect.any(String), "a")
  })

  it("pauses the batch when a write failed because the folder permission lapsed", async () => {
    ensureHandlePermission.mockResolvedValue(false)
    const b = batch({}, dir)
    expect(await recordPhotoFailure(b, image, new Error("denied"), 1)).toBe(true)
    // Only asks whether the permission still holds; it never prompts from here
    expect(ensureHandlePermission).toHaveBeenCalledWith(dir, "readwrite", false)
    expect(b.result.failed).toHaveLength(1)
  })

  it("carries on when the folder is still writable, or the failure was not a write", async () => {
    ensureHandlePermission.mockResolvedValue(true)
    expect(await recordPhotoFailure(batch({}, dir), image, new Error("x"), 1)).toBe(false)
    ensureHandlePermission.mockResolvedValue(false)
    expect(await recordPhotoFailure(batch({}, dir), image, new ExportPhotoError("memory"), 1)).toBe(false)
  })
})
