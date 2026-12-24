/**
 * The GL context of the WebGL2 renderer and the textures uploaded into it: the source photo, the LUT, and the brush
 * and AI mask coverage.
 */

import { isLinearImage, rasterizeBrushMask, setLinearClamp, uploadSourceTexture } from "../helpers"
import type { PhotoMatch } from "@/core/entities/edit-settings"
import type { BrushMask, Mask } from "@/core/entities/masks"
import type { DisplayImage, LinearImage, RawColor } from "@/core/color/types"
import type { ParsedLUT } from "@/core/render/types"
import { QUAD, SCRATCH_UNIT } from "@/core/render/constants"
import { brushVersion, tileUniforms } from "@/core/render/helpers"

export class WebGLResources {
  protected gl: WebGL2RenderingContext | null = null
  protected readonly canvas: HTMLCanvasElement | OffscreenCanvas
  protected readonly vao: WebGLVertexArrayObject | null = null
  protected sourceTex: WebGLTexture | null = null
  protected sourceWidth = 0
  protected sourceHeight = 0
  /** Full-frame placement of the current render's target (`RenderOptions.tile`; identity for a normal render). */
  protected tu = tileUniforms(null, 1, 1, true)
  /** Scale of the detail parameters for the current render (ADR-0049). */
  protected detailScale = 1
  /** Bumped on every source texture change (`setImage`, camera-match re-upload): part of the geometry cache key. */
  protected sourceVersion = 0
  protected lutTex: WebGLTexture | null = null
  protected lutEnabled = false
  protected readonly brushTexCache = new Map<string, { tex: WebGLTexture; version: string }>()
  /** AI mask bitmaps registered from outside (Phase 3), keyed by mask id. */
  /** Upload generation per AI mask id (cache key: a re-upload is a new texture). */
  protected readonly aiGen = new Map<string, number>()
  private genCounter = 0
  protected readonly aiMaskTex = new Map<string, WebGLTexture>()
  protected readonly floatRenderable: boolean = false
  /** Camera colour of a PV2 linear source (null: display-referred source). */
  protected linearColor: RawColor | null = null
  /** A linear source drawn as 8-bit (no float targets), and the camera match its texture was rendered with. */
  protected displayLinear: LinearImage | null = null
  protected displayMatch: PhotoMatch | undefined

  constructor(canvas: HTMLCanvasElement | OffscreenCanvas) {
    this.canvas = canvas
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
      antialias: false
    }) as WebGL2RenderingContext | null
    if (!gl) return
    this.gl = gl
    this.floatRenderable = !!gl.getExtension("EXT_color_buffer_float")

    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, QUAD, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    this.vao = vao
  }

  get isAvailable(): boolean {
    return this.gl !== null
  }

  // ------------------------------------------------------------------ setup

  /**
   * Uploads the photo as the source texture.
   * @param source - The decoded photo.
   */
  setImage(
    source: ImageBitmap | HTMLCanvasElement | OffscreenCanvas | ImageData | LinearImage | DisplayImage
  ): void {
    const gl = this.gl
    if (!gl) return
    if (this.sourceTex) gl.deleteTexture(this.sourceTex)
    this.sourceTex = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + SCRATCH_UNIT)
    gl.bindTexture(gl.TEXTURE_2D, this.sourceTex)
    // No UNPACK_FLIP_Y: it is ignored for ImageBitmap sources, so the geometry pass flips y at sample time instead
    // (keeps ImageBitmap and canvas uploads consistent).
    this.linearColor = uploadSourceTexture(gl, source, this.floatRenderable)
    // No float targets: the 8-bit rendering must carry the photo's camera look (ADR-0032); `render` re-uploads it.
    this.displayLinear = isLinearImage(source) && !this.floatRenderable ? source : null
    this.displayMatch = undefined
    this.sourceVersion++
    this.sourceWidth = source.width
    this.sourceHeight = source.height
  }

  /**
   * Registers a rasterized AI mask (Phase 3). The source is drawn into a
   * canvas before upload so UNPACK_FLIP_Y applies consistently (it is
   * ignored for ImageBitmap sources).
   * @param maskId - The mask id.
   * @param source - The coverage bitmap, or null to remove it.
   */
  setMaskBitmap(maskId: string, source: ImageBitmap | OffscreenCanvas | null): void {
    const gl = this.gl
    if (!gl) return
    const existing = this.aiMaskTex.get(maskId)
    if (existing) {
      gl.deleteTexture(existing)
      this.aiMaskTex.delete(maskId)
    }
    if (!source) return

    const canvas = new OffscreenCanvas(source.width, source.height)
    canvas.getContext("2d")!.drawImage(source, 0, 0)

    const tex = gl.createTexture()!
    gl.activeTexture(gl.TEXTURE0 + SCRATCH_UNIT)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    setLinearClamp(gl)
    this.aiMaskTex.set(maskId, tex)
    this.aiGen.set(maskId, ++this.genCounter)
  }

  /**
   * Whether an AI mask's bitmap is uploaded.
   * @param maskId - The mask id.
   * @returns True when it is.
   */
  hasMaskBitmap(maskId: string): boolean {
    return this.aiMaskTex.has(maskId)
  }

  /**
   * Uploads a 3D LUT texture, or removes it.
   * @param lut - The parsed LUT, or null.
   */
  setLUT(lut: ParsedLUT | null): void {
    const gl = this.gl
    if (!gl) return
    if (this.lutTex) {
      gl.deleteTexture(this.lutTex)
      this.lutTex = null
    }
    this.lutEnabled = false
    if (!lut) return
    const tex = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + SCRATCH_UNIT)
    gl.bindTexture(gl.TEXTURE_3D, tex)
    // RGB8 rows are size*3 bytes (51/99/195 for the usual 17/33/65-point LUTs), not a multiple of the default
    // UNPACK_ALIGNMENT of 4: without this the upload is invalid and the LUT renders near-black.
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB8, lut.size, lut.size, lut.size, 0, gl.RGB, gl.UNSIGNED_BYTE, lut.data)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE)
    this.lutTex = tex
    this.lutEnabled = true
  }

  /**
   * A brush mask's coverage texture, re-rasterised only when its strokes change.
   * @param mask - The brush mask.
   * @returns The texture.
   */
  private getBrushTexture(mask: BrushMask): WebGLTexture {
    const gl = this.gl!
    const version = brushVersion(mask)
    const cached = this.brushTexCache.get(mask.id)
    if (cached?.version === version) return cached.tex

    const w = 1024
    const h = Math.max(1, Math.round((this.tu.srcSize[1] / Math.max(this.tu.srcSize[0], 1)) * 1024))
    const canvas = rasterizeBrushMask(mask, w, h)
    const tex = cached?.tex ?? gl.createTexture()!
    gl.activeTexture(gl.TEXTURE0 + SCRATCH_UNIT)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, canvas)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    setLinearClamp(gl)
    this.brushTexCache.set(mask.id, { tex, version })
    return tex
  }

  /**
   * Resolves a mask's coverage texture (brush raster / AI bitmap), or null.
   * @param mask - The mask.
   * @returns The texture, or null for shape masks.
   */
  protected maskTextureFor(mask: Mask): WebGLTexture | null {
    if (mask.kind === "brush") return this.getBrushTexture(mask)
    if (mask.kind.startsWith("ai-")) return this.aiMaskTex.get(mask.id) ?? null
    return null
  }
}
