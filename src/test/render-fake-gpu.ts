/**
 * A recording WebGPU device for renderer tests: it keeps every texture, buffer and draw so a test can assert what was
 * drawn from what, and what was released. No shader runs; pixel results belong to the golden tests.
 */
import { vi } from "bun:test"
import { stubGlobal } from "@/test/globals"

export interface GpuTex {
  id: number
  desc: { size: number[]; format: string; dimension?: string; usage: number }
  destroyed: number
  /** Bytes written by `queue.writeTexture`, or the object given to `copyExternalImageToTexture`. */
  data?: ArrayBufferView
  external?: unknown
  layout?: { bytesPerRow: number; rowsPerImage?: number }
  createView(desc?: { dimension?: string }): GpuView
  destroy(): void
}
export interface GpuView {
  tex: GpuTex
  dimension?: string
}
interface GpuBuf {
  size: number
  usage: number
  destroyed: number
  unmapped: number
  /** Uniform blocks by ring offset. */
  writes: Map<number, Float32Array>
  source?: { tex: GpuTex; bytesPerRow: number }
  mapAsync(): Promise<void>
  getMappedRange(): ArrayBuffer
  unmap(): void
  destroy(): void
}
export interface GpuPass {
  code: string
  format: string
  target: GpuTex
  uniforms: Float32Array
  inputs: GpuView[]
  vertices: number
  ended: boolean
}

export function fakeWebGPU(init: { adapter?: boolean; context?: boolean; deviceError?: boolean } = {}) {
  const textures: GpuTex[] = []
  const buffers: GpuBuf[] = []
  const passes: GpuPass[] = []
  let nextId = 0
  let loseDevice!: () => void

  const texture = (desc: GpuTex["desc"]): GpuTex => {
    const tex: GpuTex = {
      id: nextId++,
      desc,
      destroyed: 0,
      createView: d => ({ tex, dimension: d?.dimension }),
      destroy: () => void tex.destroyed++
    }
    textures.push(tex)
    return tex
  }
  const canvasTexture = texture({ size: [0, 0], format: "canvas", usage: 0 })
  textures.length = 0

  const state = {
    textures,
    buffers,
    passes,
    canvasTexture,
    modules: 0,
    pipelines: 0,
    submits: 0,
    configures: [] as { format: string; alphaMode: string }[],
    requiredLimits: undefined as unknown,
    /** Fills a readback buffer from the texture copied into it. */
    readback: (_bytes: Uint8Array, _tex: GpuTex, _bytesPerRow: number): void => {},
    lose: () => loseDevice()
  }

  const device = {
    lost: new Promise<void>(resolve => (loseDevice = resolve)),
    createSampler: () => ({}),
    createTexture: (desc: GpuTex["desc"]) => texture(desc),
    createBuffer({ size, usage }: { size: number; usage: number }): GpuBuf {
      const buf: GpuBuf = {
        size,
        usage,
        destroyed: 0,
        unmapped: 0,
        writes: new Map(),
        mapAsync: async () => {},
        getMappedRange: () => {
          const bytes = new Uint8Array(size)
          if (buf.source) state.readback(bytes, buf.source.tex, buf.source.bytesPerRow)
          return bytes.buffer
        },
        unmap: () => void buf.unmapped++,
        destroy: () => void buf.destroyed++
      }
      buffers.push(buf)
      return buf
    },
    createShaderModule: ({ code }: { code: string }) => (state.modules++, { code }),
    createRenderPipeline(desc: { fragment: { module: { code: string }; targets: { format: string }[] } }) {
      state.pipelines++
      const code = desc.fragment.module.code
      return { code, format: desc.fragment.targets[0].format, getBindGroupLayout: () => ({}) }
    },
    createBindGroup: (desc: { entries: { binding: number; resource: unknown }[] }) => desc,
    createCommandEncoder() {
      return {
        beginRenderPass(desc: { colorAttachments: { view: GpuView }[] }) {
          const pass = { target: desc.colorAttachments[0].view.tex, vertices: 0, ended: false } as GpuPass
          return {
            setPipeline(p: { code: string; format: string }) {
              pass.code = p.code
              pass.format = p.format
            },
            setBindGroup(_i: number, group: { entries: { binding: number; resource: unknown }[] }) {
              const [u, , ...views] = group.entries
              const { buffer, offset } = u.resource as { buffer: GpuBuf; offset: number }
              pass.uniforms = buffer.writes.get(offset)!
              pass.inputs = views.map(v => v.resource as GpuView)
            },
            draw: (n: number) => void (pass.vertices = n),
            end() {
              pass.ended = true
              passes.push(pass)
            }
          }
        },
        copyTextureToBuffer(src: { texture: GpuTex }, dst: { buffer: GpuBuf; bytesPerRow: number }) {
          dst.buffer.source = { tex: src.texture, bytesPerRow: dst.bytesPerRow }
        },
        finish: () => ({})
      }
    },
    queue: {
      writeBuffer(buffer: GpuBuf, offset: number, data: Float32Array) {
        buffer.writes.set(offset, data.slice())
      },
      writeTexture(dst: { texture: GpuTex }, data: ArrayBufferView, layout: GpuTex["layout"]) {
        dst.texture.data = data
        dst.texture.layout = layout
      },
      copyExternalImageToTexture(src: { source: unknown }, dst: { texture: GpuTex }) {
        dst.texture.external = src.source
      },
      submit: () => void state.submits++
    }
  }

  const adapter = {
    limits: { maxBufferSize: 1024, maxTextureDimension2D: 16384 },
    requestDevice: async (desc: { requiredLimits: unknown }) => {
      if (init.deviceError) throw new Error("device refused")
      state.requiredLimits = desc.requiredLimits
      return device
    }
  }
  const gpu = {
    requestAdapter: vi.fn(async () => (init.adapter === false ? null : adapter)),
    getPreferredCanvasFormat: () => "bgra8unorm"
  }
  const context = {
    configure: (c: { format: string; alphaMode: string }) => void state.configures.push(c),
    getCurrentTexture: () => canvasTexture
  }
  const canvas = {
    width: 100,
    height: 50,
    getContext: (type: string) => (type === "webgpu" && init.context !== false ? context : null)
  }

  stubGlobal("navigator", { gpu })
  stubGlobal("GPUBufferUsage", { UNIFORM: 1, COPY_DST: 2, MAP_READ: 4 })
  stubGlobal("GPUTextureUsage", { TEXTURE_BINDING: 1, COPY_DST: 2, RENDER_ATTACHMENT: 4, COPY_SRC: 8 })
  stubGlobal("GPUMapMode", { READ: 1 })

  return Object.assign(state, {
    gpu,
    device: device as unknown as GPUDevice,
    canvas: canvas as unknown as HTMLCanvasElement
  })
}
