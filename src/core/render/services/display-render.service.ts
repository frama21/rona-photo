/**
 * Renders a PV2 linear image to its as-shot display bitmap on the GPU (the same ADJUST prologue and camera profile
 * as Develop, default settings), falling back to the CPU `linearToDisplayRgba` when no GPU renderer exists.
 * One shared offscreen renderer, so decoding many RAWs (import) costs one context (ADR-0024).
 */

import type { LinearImage } from "@/core/color/types/raw-color.types"
import { linearToDisplayRgba } from "@/core/color/helpers/linear-image.helpers"
import { createDefaultEditSettings, type PhotoMatch } from "@/shared/entities/edit-settings"
import { createRendererLease } from "../helpers/renderer-lease.helpers"

const lease = createRendererLease({ width: 1, height: 1, preference: () => "auto", resizeOnAcquire: true })

/** Serialises GPU renders (one canvas). */
let queue: Promise<unknown> = Promise.resolve()

/**
 * The as-shot display rendering of a linear image.
 * @param linear - The linear image.
 * @param match - The photo's own refinement of the default profile (ADR-0032), when it has one.
 * @returns The display bitmap.
 */
export function renderDisplayBitmap(linear: LinearImage, match?: PhotoMatch): Promise<ImageBitmap> {
  const run = queue.then(async () => {
    const renderer = await lease.acquire(linear.width, linear.height).catch(() => null)
    if (renderer?.isAvailable) {
      renderer.setImage(linear)
      const settings = createDefaultEditSettings()
      if (match) settings.cameraProfile.match = match
      renderer.render(settings, [], { applyCrop: false, grainSeed: 1 })
      const snap = await renderer.snapshot()
      if (snap) return snap
    }
    return createImageBitmap(new ImageData(linearToDisplayRgba(linear, match), linear.width, linear.height))
  })
  queue = run.catch(() => undefined)
  return run
}
