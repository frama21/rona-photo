import { toneCurveTable, type EditSettings } from "@/shared/entities/edit-settings"

/**
 * Sets the WebGL2 adjust pass's tone-curve uniforms (ADR-0052): `uCurveOn`, and `uCurve` when the curve bends.
 * @param gl - The context, with the adjust program in use.
 * @param loc - Looks a uniform location up by name.
 * @param settings - The develop settings.
 */
export function setToneCurveUniforms(
  gl: WebGL2RenderingContext,
  loc: (name: string) => WebGLUniformLocation | null,
  settings: EditSettings
): void {
  const curve = toneCurveTable(settings.toneCurve)
  gl.uniform1i(loc("uCurveOn"), curve ? 1 : 0)
  if (curve) gl.uniform4fv(loc("uCurve"), curve)
}
