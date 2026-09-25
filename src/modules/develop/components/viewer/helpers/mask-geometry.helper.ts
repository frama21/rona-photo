/** Pure geometry of the mask gizmos: hit tests and pointer → mask parameters (display px in, normalized values out). */
import type { LinearMask, RadialMask } from "@/shared/entities/masks"
import { degToRad, normalizeAngleDeg } from "@/core/helpers"

export interface Point {
  x: number
  y: number
}

/** Display-px gap between the radial ellipse's top and its rotate handle. */
export const ROTATE_HANDLE_GAP = 22
/** Hit radius (display px) of the gradient handles. */
export const HANDLE_HIT_PX = 12
/** Smallest allowed normalized radius, so a radial mask never collapses to nothing. */
export const MIN_RADIUS = 0.005

/**
 * Rotates a screen-space delta (e.g. pointer − pivot) by angleDeg, using the
 * same convention the shaders and <g transform="rotate(deg)"> share: positive
 * angle sweeps +x toward +y (clockwise on screen). Pass -mask.angle to bring
 * a world delta into the ellipse's local, unrotated frame — mirrors the
 * shaders' own `d = rotate(d, -angleRad)`.
 * @param d - The delta.
 * @param angleDeg - The angle in degrees.
 * @returns The rotated delta.
 */
export function rotateDelta(d: Point, angleDeg: number): Point {
  const rad = degToRad(angleDeg)
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  return { x: d.x * cos - d.y * sin, y: d.x * sin + d.y * cos }
}

export type LinearTarget = "p0" | "p1" | "new"
export type RadialTarget = "move" | "rx" | "ry" | "rotate" | "new"

/**
 * Which end of an existing linear gradient the pointer grabbed (or "new" to start another).
 * @param local - The pointer in display pixels.
 * @param mask - The active linear mask, if any.
 * @param toDisplay - Maps normalised points to display pixels.
 * @returns The grabbed end, or "new".
 */
export function hitLinear(local: Point, mask: LinearMask | null, toDisplay: (p: Point) => Point): LinearTarget {
  if (!mask) return "new"
  const p0 = toDisplay({ x: mask.x0, y: mask.y0 })
  const p1 = toDisplay({ x: mask.x1, y: mask.y1 })
  if (Math.hypot(local.x - p0.x, local.y - p0.y) < HANDLE_HIT_PX) return "p0"
  if (Math.hypot(local.x - p1.x, local.y - p1.y) < HANDLE_HIT_PX) return "p1"
  return "new"
}

/**
 * Which part of an existing radial gradient the pointer grabbed.
 * @param local - The pointer in display pixels.
 * @param mask - The active radial mask, if any.
 * @param toDisplay - Maps normalised points to display pixels.
 * @param fullDispW - Full image display width.
 * @param fullDispH - Full image display height.
 * @returns The grabbed handle, or "new".
 */
export function hitRadial(
  local: Point,
  mask: RadialMask | null,
  toDisplay: (p: Point) => Point,
  fullDispW: number,
  fullDispH: number
): RadialTarget {
  if (!mask) return "new"
  const c = toDisplay({ x: mask.cx, y: mask.cy })
  const rxPx = mask.rx * fullDispW
  const ryPx = mask.ry * fullDispH
  // Un-rotate the pointer into the ellipse's local (unrotated) frame so
  // hit tests can compare against the same fixed positions the gizmo draws
  // before its <g rotate(...)> wrapper spins them into view.
  const d = rotateDelta({ x: local.x - c.x, y: local.y - c.y }, -mask.angle)
  const rotateLocalY = -(ryPx + ROTATE_HANDLE_GAP)
  if (Math.hypot(d.x, d.y - rotateLocalY) < HANDLE_HIT_PX) return "rotate"
  if (Math.hypot(d.x - rxPx, d.y) < HANDLE_HIT_PX) return "rx"
  if (Math.hypot(d.x, d.y - ryPx) < HANDLE_HIT_PX) return "ry"
  if (rxPx > 0 && ryPx > 0 && (d.x / rxPx) ** 2 + (d.y / ryPx) ** 2 <= 1) return "move"
  return "new"
}

/**
 * Absolute angle (degrees, wrapped) of the rotate handle from the ellipse centre, computed in DISPLAY space, which is
 * isotropic (a uniform rescale of image space), unlike normalized cx/cy which are scaled independently per axis and
 * would shear a rotation on a non-square image. The handle's rest position is "up" (-90°), so +90 makes it track the
 * cursor with no jump at angle 0.
 * @param local - The pointer in display pixels.
 * @param center - The ellipse centre in display pixels.
 * @returns The angle in degrees.
 */
export function radialAngleFromPointer(local: Point, center: Point): number {
  return normalizeAngleDeg(Math.atan2(local.y - center.y, local.x - center.x) * (180 / Math.PI) + 90)
}

/**
 * Normalized radii for a pointer position: un-rotate the DISPLAY-space delta into the ellipse's local frame, then divide
 * by the full-image display size — the shader's own order ("rotate in isotropic units, then per-axis normalized scale").
 * @param local - The pointer in display pixels.
 * @param center - The ellipse centre in display pixels.
 * @param angleDeg - The ellipse's rotation.
 * @param fullDispW - Full image display width.
 * @param fullDispH - Full image display height.
 * @returns The normalised radii.
 */
export function radialRadiiFromPointer(
  local: Point,
  center: Point,
  angleDeg: number,
  fullDispW: number,
  fullDispH: number
): { rx: number; ry: number } {
  const d = rotateDelta({ x: local.x - center.x, y: local.y - center.y }, -angleDeg)
  return {
    rx: Math.max(MIN_RADIUS, Math.abs(d.x) / fullDispW),
    ry: Math.max(MIN_RADIUS, Math.abs(d.y) / fullDispH)
  }
}
