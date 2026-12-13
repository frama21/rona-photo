import type { LinearCacheMeta, LinearImage, RawColor } from "@/core/color/types"

/** A request to the linear worker. `id` pairs it with its reply. */
export type LinearWorkerRequest =
  | { type: "probe"; id: number }
  | {
      type: "to-linear"
      id: number
      /** LibRaw's packed 16-bit pixels (transferred in). */
      data: Uint16Array
      width: number
      height: number
      colors: number
      color: RawColor
      maxDim?: number
    }
  | { type: "encode-cache"; id: number; image: LinearImage; meta?: LinearCacheMeta }
  | { type: "decode-cache"; id: number; buffer: ArrayBuffer }

/** A reply of the linear worker. */
export type LinearWorkerReply =
  | { type: "probe"; id: number }
  | { type: "linear"; id: number; image: LinearImage | null }
  | { type: "cache"; id: number; blob: Blob }
  | { type: "error"; id: number; message: string }

/** A handled request: the reply and the buffers to transfer with it. */
export interface LinearWorkerResult {
  reply: LinearWorkerReply
  transfer: Transferable[]
}

/** A request waiting for its reply in the client. */
export interface PendingLinear {
  resolve: (reply: LinearWorkerReply) => void
  reject: (reason: unknown) => void
}
