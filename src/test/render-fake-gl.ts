/**
 * A recording WebGL2 context for renderer tests: programs, textures, framebuffers, uniforms by name and every draw with
 * its inputs, so a test can assert what was drawn from what, and what was released. No shader runs.
 */

export interface GlTex {
  id: number
  deleted: number
  /** Arguments of the last `texImage2D`/`texImage3D`, without the target. */
  upload?: unknown[]
  /** `UNPACK_FLIP_Y_WEBGL` / `UNPACK_ALIGNMENT` at upload time. */
  flipY?: boolean
  alignment?: number
}
interface GlProgram {
  fragment: string
  uniforms: Record<string, unknown[]>
  deleted: number
}
export interface GlDraw {
  /** Fragment shader source of the program in use. */
  code: string
  uniforms: Record<string, unknown[]>
  /** Null: the canvas. */
  target: GlTex | null
  viewport: number[]
  /** Textures by unit at draw time. */
  units: (GlTex | null)[]
}

export function fakeGl(init: { float?: boolean } = {}) {
  const textures: GlTex[] = []
  const framebuffers: { texture: GlTex | null; deleted: number }[] = []
  const programs: GlProgram[] = []
  const buffers: { deleted: number; size?: number }[] = []
  const draws: GlDraw[] = []
  const units: (GlTex | null)[] = []
  const pixelStore: Record<number, unknown> = {}
  let unit = 0
  let program: GlProgram | null = null
  let framebuffer: (typeof framebuffers)[number] | null = null
  let viewport: number[] = []
  let packBuffer: unknown = null

  const state = {
    textures,
    framebuffers,
    programs,
    buffers,
    draws,
    syncsDeleted: 0,
    lost: false,
    compiles: true,
    links: true,
    deletedShaders: 0,
    readType: 0,
    error: 0,
    /** Fills the destination of a `readPixels` / `getBufferSubData`. */
    read: (_out: ArrayBufferView): void => {},
    readCalls: [] as unknown[][]
  }

  /** Constants: the ones arithmetic or literals depend on are fixed, the rest get a unique number on first use. */
  const constants: Record<string, number> = { TEXTURE0: 1000, TEXTURE_2D: 0x0de1, NO_ERROR: 0 }
  let nextConstant = 1

  const uniform = (loc: { program: GlProgram; name: string }, ...values: unknown[]) => {
    loc.program.uniforms[loc.name] = values
  }
  const upload = (...args: unknown[]) => {
    const tex = units[unit]!
    tex.upload = args
    tex.flipY = !!pixelStore[gl.UNPACK_FLIP_Y_WEBGL as number]
    tex.alignment = (pixelStore[gl.UNPACK_ALIGNMENT as number] as number) ?? 4
  }

  const api: Record<string, unknown> = {
    getExtension: () => (init.float === false ? null : {}),
    createShader: () => ({ source: "" }),
    shaderSource: (s: { source: string }, src: string) => void (s.source = src),
    getShaderParameter: () => state.compiles,
    getShaderInfoLog: () => "syntax error at line 3",
    deleteShader: () => void state.deletedShaders++,
    createProgram: () => {
      const p: GlProgram = { fragment: "", uniforms: {}, deleted: 0 }
      programs.push(p)
      return p
    },
    attachShader: (p: GlProgram, s: { source: string }) => void (p.fragment = s.source),
    getProgramParameter: () => state.links,
    getProgramInfoLog: () => "varying mismatch",
    useProgram: (p: GlProgram) => void (program = p),
    deleteProgram: (p: GlProgram) => void p.deleted++,
    getUniformLocation: (p: GlProgram, name: string) => ({ program: p, name }),
    uniform1i: uniform,
    uniform1f: uniform,
    uniform2f: uniform,
    uniform4f: uniform,
    uniform4fv: uniform,
    uniformMatrix3fv: uniform,
    createVertexArray: () => ({}),
    createBuffer: () => {
      const b = { deleted: 0 }
      buffers.push(b)
      return b
    },
    bindBuffer: (target: number, b: unknown) => void (target === gl.PIXEL_PACK_BUFFER && (packBuffer = b)),
    deleteBuffer: (b: { deleted: number }) => void b.deleted++,
    createTexture: () => {
      const t: GlTex = { id: textures.length, deleted: 0 }
      textures.push(t)
      return t
    },
    deleteTexture: (t: GlTex) => void t.deleted++,
    activeTexture: (n: number) => void (unit = n - 1000),
    bindTexture: (_target: number, t: GlTex | null) => void (units[unit] = t),
    pixelStorei: (key: number, value: unknown) => void (pixelStore[key] = value),
    texImage2D: (_target: number, ...rest: unknown[]) => upload(...rest),
    texImage3D: (_target: number, ...rest: unknown[]) => upload(...rest),
    createFramebuffer: () => {
      const f = { texture: null, deleted: 0 }
      framebuffers.push(f)
      return f
    },
    deleteFramebuffer: (f: { deleted: number }) => void f.deleted++,
    bindFramebuffer: (_target: number, f: typeof framebuffer) => void (framebuffer = f),
    framebufferTexture2D: (_t: number, _a: number, _tt: number, tex: GlTex) => void (framebuffer!.texture = tex),
    viewport: (...v: number[]) => void (viewport = v),
    drawArrays: () => {
      draws.push({
        code: program!.fragment,
        uniforms: { ...program!.uniforms },
        target: framebuffer?.texture ?? null,
        viewport,
        units: [...units]
      })
    },
    getParameter: () => state.readType,
    getError: () => state.error,
    readPixels: (...args: unknown[]) => {
      state.readCalls.push(args)
      const out = args[6]
      if (ArrayBuffer.isView(out)) state.read(out)
    },
    getBufferSubData: (_t: number, _o: number, out: ArrayBufferView) => {
      if (!packBuffer) throw new Error("no pack buffer bound")
      state.read(out)
    },
    fenceSync: () => ({}),
    clientWaitSync: () => gl.ALREADY_SIGNALED,
    deleteSync: () => void state.syncsDeleted++,
    isContextLost: () => state.lost
  }

  const gl = new Proxy(api, {
    get(t, key: string) {
      if (key in t) return t[key]
      if (/^[A-Z0-9_]+$/.test(key)) return (constants[key] ??= nextConstant++)
      return (t[key] = () => {})
    }
  }) as unknown as Record<string, number> & WebGL2RenderingContext

  const canvas = { width: 100, height: 50, getContext: (type: string) => (type === "webgl2" ? gl : null) }

  return Object.assign(state, { gl: gl as WebGL2RenderingContext, canvas: canvas as unknown as HTMLCanvasElement })
}
