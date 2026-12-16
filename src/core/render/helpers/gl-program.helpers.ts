import { VERT_QUAD } from "@/core/render/constants"

/**
 * Compiles and links a fragment shader against the full-screen quad vertex shader.
 * @param gl - The WebGL2 context.
 * @param name - The program's name, for error messages.
 * @param fragSrc - Fragment shader source.
 * @returns The program.
 */
export function createGlProgram(gl: WebGL2RenderingContext, name: string, fragSrc: string): WebGLProgram {
  /**
   * Compiles one shader, throwing with the info log on failure.
   * @param type - VERTEX_SHADER or FRAGMENT_SHADER.
   * @param src - The GLSL source.
   * @returns The shader.
   */
  const compile = (type: number, src: string): WebGLShader => {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, src)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(shader)
      gl.deleteShader(shader)
      throw new Error(`Shader "${name}" compile error: ${info}`)
    }
    return shader
  }

  const program = gl.createProgram()!
  gl.attachShader(program, compile(gl.VERTEX_SHADER, VERT_QUAD))
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragSrc))
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`Program "${name}" link error: ${gl.getProgramInfoLog(program)}`)
  }
  return program
}
