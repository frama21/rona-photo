/** The bitmap of an AI mask belongs to the project the photo is in, also when another project opens while it runs. */
import { afterEach, beforeEach, expect, it, vi } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { resetStore } from "../../../../../test/store-test-utils"
import { useAppStore } from "@/app/stores"
import { aiSessions } from "@/core/ai/services"
import { storage } from "@/core/storage/services"
import { generateSubjectMask } from "@/features/develop/components/masking/services/ai-mask.service"

/** jsdom has no canvas: the calls only need to return buffers of the right size. */
class FakeOffscreenCanvas {
  constructor(
    public width: number,
    public height: number
  ) {}
  getContext() {
    const image = (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h })
    return {
      drawImage: () => {},
      putImageData: () => {},
      createImageData: image,
      getImageData: (_x: number, _y: number, w: number, h: number) => image(w, h)
    }
  }
  convertToBlob = async () => new Blob()
}

beforeEach(() => {
  resetStore(["a"])
  stubGlobal("OffscreenCanvas", FakeOffscreenCanvas)
  stubGlobal("createImageBitmap", async () => ({}))
})
afterEach(() => {
  vi.restoreAllMocks()
  unstubAllGlobals()
})

it("stores the bitmap in the project the mask was started in", async () => {
  let open = (): void => {}
  const gate = new Promise<void>(resolve => (open = resolve))
  const output = { out: { data: new Float32Array(0) } }
  vi.spyOn(aiSessions, "createTensor").mockResolvedValue({} as never)
  vi.spyOn(aiSessions, "loadModel").mockResolvedValue({ outputNames: ["out"], run: async () => output } as never)
  vi.spyOn(aiSessions, "run").mockImplementation(() => gate.then(() => output as never))
  const writeAsset = vi.fn(async () => undefined)
  Object.assign(storage, { writeAsset })

  const done = generateSubjectMask({ width: 8, height: 8 } as ImageBitmap, 0, false)
  useAppStore.setState(s => {
    s.catalog.projectId = "p2"
  })
  open()
  await done
  expect(writeAsset).toHaveBeenCalledWith("p1", "masks", expect.any(String), expect.anything())
})

it("marks the status operation as failed with the reason and passes the error on when detection fails", async () => {
  vi.spyOn(aiSessions, "createTensor").mockResolvedValue({} as never)
  vi.spyOn(aiSessions, "loadModel").mockRejectedValue(new Error("model missing"))
  await expect(generateSubjectMask({ width: 8, height: 8 } as ImageBitmap, 0, true)).rejects.toThrow(
    "model missing"
  )
  const [op] = useAppStore.getState().status.operations
  expect(op).toMatchObject({ state: "error", error: "model missing" })
})
